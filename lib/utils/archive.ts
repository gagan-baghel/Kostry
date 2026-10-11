import mongoose from 'mongoose';
import Chapter from '@/lib/models/Chapter';

/**
 * Is this chapter, or anything above it, archived?
 *
 * One round trip: `$graphLookup` walks the parent chain inside MongoDB. It used
 * to be one query per level of the tree, run sequentially, on every chapter
 * read and write that checks it, so cost grew with how deep a story went.
 */
export async function hasArchivedAncestor(
    chapterId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession
): Promise<boolean> {
    const [result] = await Chapter.aggregate<{ archived: boolean }>([
        // Aggregation does not cast, so the id must already be an ObjectId.
        { $match: { _id: new mongoose.Types.ObjectId(String(chapterId)) } },
        {
            $graphLookup: {
                from: Chapter.collection.name,
                startWith: '$parentChapter',
                connectFromField: 'parentChapter',
                connectToField: '_id',
                as: 'ancestors',
            },
        },
        { $project: { archived: { $or: ['$isArchived', { $in: [true, '$ancestors.isArchived'] }] } } },
    ]).session(session || null);
    return result?.archived === true;
}

/**
 * Ids of `rootId` and everything below it.
 *
 * With `skipExplicitlyArchived`, a descendant that was archived in its own
 * right is left out together with its whole subtree. Unarchiving uses that: the
 * chapters under such a descendant were hidden by its archival, not by this
 * one, so they must stay hidden (and stay out of the story's counts).
 */
export async function collectSubtreeIds(
    rootId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession,
    options: { skipExplicitlyArchived?: boolean } = {}
): Promise<mongoose.Types.ObjectId[]> {
    const ids: mongoose.Types.ObjectId[] = [];
    const queue: mongoose.Types.ObjectId[] = [rootId];
    const visited = new Set<string>([String(rootId)]);

    while (queue.length > 0) {
        const batch = queue.splice(0, 100);
        ids.push(...batch);
        const children = await Chapter.find({ parentChapter: { $in: batch } })
            .select('_id isArchived archivedExplicit')
            .session(session || null)
            .lean();
        for (const child of children) {
            if (options.skipExplicitlyArchived && child.isArchived && child.archivedExplicit) continue;
            if (visited.has(String(child._id))) continue;
            visited.add(String(child._id));
            queue.push(new mongoose.Types.ObjectId(child._id));
        }
    }

    return ids;
}

export async function archiveSubtree(
    rootId: mongoose.Types.ObjectId,
    userId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession
): Promise<mongoose.Types.ObjectId[]> {
    const ids = await collectSubtreeIds(rootId, session);
    await Chapter.updateMany(
        { _id: { $in: ids } },
        { $set: { isArchived: true, archivedAt: new Date(), archivedBy: userId } },
        { session }
    );
    await Chapter.updateOne(
        { _id: rootId },
        { $set: { archivedExplicit: true } },
        { session }
    );
    return ids;
}

export async function unarchiveSubtree(
    rootId: mongoose.Types.ObjectId,
    session?: mongoose.ClientSession
): Promise<mongoose.Types.ObjectId[]> {
    const ids = await collectSubtreeIds(rootId, session, { skipExplicitlyArchived: true });
    await Chapter.updateOne(
        { _id: rootId },
        { $set: { archivedExplicit: false } },
        { session }
    );
    await Chapter.updateMany(
        { _id: { $in: ids }, archivedExplicit: { $ne: true } },
        { $set: { isArchived: false, archivedAt: null, archivedBy: null } },
        { session }
    );
    return ids;
}

export function canViewArchivedChapter(params: {
    chapterAuthorId: string;
    storyAuthorId?: string | null;
    branchType: 'canonical' | 'fanfiction' | 'pending';
    viewerId?: string | null;
}): boolean {
    const { chapterAuthorId, storyAuthorId, branchType, viewerId } = params;
    if (!viewerId) return false;
    if (branchType === 'canonical') {
        return viewerId === chapterAuthorId || (!!storyAuthorId && viewerId === storyAuthorId);
    }
    if (branchType === 'fanfiction') {
        return viewerId === chapterAuthorId;
    }
    return false;
}
