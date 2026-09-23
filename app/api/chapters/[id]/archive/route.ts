import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import MergeRequest from '@/lib/models/MergeRequest';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort } from '@/lib/api/notify';
import { revalidateStory } from '@/lib/cache-tags';
import { archiveSubtree, collectSubtreeIds } from '@/lib/utils/archive';
import { getNextFanfictionBranch } from '@/lib/utils/branching';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { slugify } from '@/lib/utils/slugify';

/**
 * `null` means the chapter was already archived: idempotent success, with no
 * notifications to send and nothing to purge from cache.
 */
type ArchiveOutcome = {
    storyId: mongoose.Types.ObjectId;
    storySlug: string;
    storyTitle: string | null;
    /** Pending submissions republished as standalone fan-fiction. */
    releasedSubmitters: Array<{ submitter: mongoose.Types.ObjectId; chapterTitle: string }>;
    /** Everyone else who contributed somewhere in the archived subtree. */
    archivedAuthorIds: string[];
} | null;

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:archive', limit: 20, windowMs: 60_000 },
            'Too many archive requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { id } = await context.params;
        const query = await resolveChapterFilter(id);

        const outcome = await runInTransaction<ArchiveOutcome>(async (session) => {
            const chapter = await Chapter.findOne(query).session(session);
            if (!chapter) {
                throw new HttpError(404, 'Chapter not found');
            }
            if (chapter.branchType === 'pending') {
                throw new HttpError(400, 'Pending chapters cannot be archived directly');
            }
            if (!chapter.parentChapter) {
                throw new HttpError(400, 'Root chapters cannot be archived');
            }
            if (chapter.isArchived) {
                return null;
            }

            const story = await Story.findById(chapter.story).select('author slug title').session(session).lean();
            if (!story) {
                throw new HttpError(404, 'Story not found');
            }

            const isStoryAuthor = story.author.toString() === user._id.toString();
            const isChapterAuthor = chapter.author.toString() === user._id.toString();
            const canArchive =
                (chapter.branchType === 'canonical' && isStoryAuthor) ||
                (chapter.branchType === 'fanfiction' && isChapterAuthor);

            if (!canArchive) {
                throw new HttpError(403, 'Not authorized to archive this chapter');
            }

            const storyId = chapter.story as mongoose.Types.ObjectId;
            const subtreeIds = await collectSubtreeIds(chapter._id, session);

            const countToRemove = await Chapter.countDocuments({
                _id: { $in: subtreeIds },
                branchType: { $in: ['canonical', 'fanfiction'] },
                isArchived: { $ne: true },
            }).session(session);

            // Pending submissions under an archived parent can never be merged,
            // so cut them loose as standalone fan-fiction rather than stranding
            // them: they keep their author and become independently addressable.
            const pendingChapters = await Chapter.find({
                _id: { $in: subtreeIds },
                branchType: 'pending',
            }).session(session);

            const releasedSubmitters: NonNullable<ArchiveOutcome>['releasedSubmitters'] = [];
            for (const pendingChapter of pendingChapters) {
                if (!pendingChapter.parentChapter) continue;

                const branchInfo = await getNextFanfictionBranch(
                    pendingChapter.parentChapter as mongoose.Types.ObjectId,
                    session
                );

                pendingChapter.chapterNumber = branchInfo.chapterNumber;
                pendingChapter.baseChapterNumber = branchInfo.baseChapterNumber;
                pendingChapter.branchId = branchInfo.branchId;
                pendingChapter.branchType = 'fanfiction';
                pendingChapter.branchOwner = pendingChapter.author;
                pendingChapter.slug = await buildUniqueSlug({
                    storyId: storyId.toString(),
                    baseSlug: `${story.slug || 'story'}-${slugify(pendingChapter.title)}`,
                    session,
                });
                await pendingChapter.save({ session });

                await MergeRequest.findOneAndUpdate(
                    { chapter: pendingChapter._id, status: 'pending' },
                    { status: 'rejected', reviewNotes: 'Parent chapter archived', decidedAt: new Date() },
                    { session }
                );

                releasedSubmitters.push({
                    submitter: pendingChapter.author as mongoose.Types.ObjectId,
                    chapterTitle: pendingChapter.title,
                });
            }

            if (countToRemove > 0) {
                await Story.findByIdAndUpdate(
                    chapter.story,
                    { $inc: { 'stats.totalChapters': -countToRemove, 'stats.totalBranches': -countToRemove } },
                    { session }
                );
            }

            const authorDocs = await Chapter.find({ _id: { $in: subtreeIds } })
                .select('author')
                .session(session)
                .lean();
            const archivedAuthorIds = Array.from(new Set(
                authorDocs
                    .map((doc) => doc.author?.toString())
                    .filter((authorId): authorId is string => Boolean(authorId))
                    .filter((authorId) => authorId !== user._id.toString())
            ));

            await archiveSubtree(chapter._id, user._id, session);

            return {
                storyId,
                storySlug: story.slug,
                storyTitle: story.title ?? null,
                releasedSubmitters,
                archivedAuthorIds,
            };
        });

        // Already archived — idempotent success, nothing changed.
        if (!outcome) {
            return NextResponse.json({ success: true, archived: true });
        }

        await notifyBestEffort(
            outcome.releasedSubmitters.map((n) => ({
                user: n.submitter,
                type: 'merge_request_rejected',
                title: '❌ Your Merge Request Was Rejected',
                message: `Your chapter "${n.chapterTitle}" was not accepted because its parent was archived. It is now published as archived fan-fiction.`,
                metadata: { storyId: outcome.storyId, storyTitle: outcome.storyTitle },
            })),
            'chapter archive: released submissions'
        );

        await notifyBestEffort(
            outcome.archivedAuthorIds.map((authorId) => ({
                user: new mongoose.Types.ObjectId(authorId),
                type: 'chapter_archived',
                title: 'Chapter Archived',
                message: `A chapter branch you contributed to in "${outcome.storyTitle || 'a story'}" was archived.`,
                metadata: { storyId: outcome.storyId },
            })),
            'chapter archive: subtree authors'
        );

        // Archiving hides a whole subtree from public reads; purge before
        // responding so the story page and branch map stop listing it.
        revalidateStory({ storyId: outcome.storyId.toString(), storySlug: outcome.storySlug });

        return NextResponse.json({ success: true, archived: true });
    } catch (error: any) {
        console.error('Archive chapter error:', error);
        return handleApiError(error, 'Failed to archive chapter');
    }
}
