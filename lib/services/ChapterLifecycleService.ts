// Chapter lifecycle writes: delete, archive, unarchive and promote-to-canon.
// Each runs in one transaction, then sends its notifications best-effort.
// Routes handle HTTP (rate limit, auth, cache purge); this module owns the writes.

import mongoose from 'mongoose';
import Chapter from '@/lib/models/Chapter';
import MergeRequest from '@/lib/models/MergeRequest';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import Story from '@/lib/models/Story';
import type { AuthUser } from '@/lib/middleware/auth';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort } from '@/lib/api/notify';
import { archiveSubtree, collectSubtreeIds, hasArchivedAncestor, unarchiveSubtree } from '@/lib/utils/archive';
import {
    canonicalBranchNumber,
    fanfictionBranchNumber,
    getNextFanfictionBranch,
    promoteLineageToCanonical,
    promotionNotifications,
} from '@/lib/utils/branching';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { slugify } from '@/lib/utils/slugify';
import { sameId } from '@/lib/utils/ids';

/** Which story's caches the caller must purge after a successful write. */
export type ChangedStory = { storyId: string; storySlug: string };

/** Canonical branches are managed by the story author; fan-fiction by its own author. */
export function canManageBranch(branchType: string, isStoryAuthor: boolean, isChapterAuthor: boolean): boolean {
    return (branchType === 'canonical' && isStoryAuthor) || (branchType === 'fanfiction' && isChapterAuthor);
}

/** Everything the transaction learned that the response and notifications need. */
type DeleteOutcome = {
    storyId: mongoose.Types.ObjectId;
    storySlug: string;
    /** Submitters whose pending chapters were rejected because the parent went away. */
    rejectedSubmitters: Array<{
        submitter: mongoose.Types.ObjectId;
        chapterTitle: string;
    }>;
    /** Set only when the story author deleted someone else's chapter. */
    deletedAuthor: {
        author: mongoose.Types.ObjectId;
        chapterTitle: string;
        message: string;
    } | null;
};

type ChapterDoc = NonNullable<Awaited<ReturnType<typeof Chapter.findOne>>>;

/**
 * Keep the parent's branch counter in step when the chapter being deleted is the
 * most recently allocated one. Anything earlier in the sequence is left alone —
 * decrementing then would hand the next contributor a branchId already in use.
 */
async function rewindParentBranchCounter(chapter: ChapterDoc, session: mongoose.ClientSession) {
    if (!chapter.parentChapter) return;

    const parent = await Chapter.findById(chapter.parentChapter).session(session);
    if (!parent) return;

    // Only the number the counter handed out last can be given back. Anything
    // else (including a promoted chapter, whose number is still fan-fiction
    // shaped) leaves the counter alone: a gap is harmless, a reused id is not.
    if (chapter.branchType === 'canonical' && parent.canonicalBranchCounter > 0) {
        const last = canonicalBranchNumber(parent, parent.canonicalBranchCounter);
        if (chapter.chapterNumber === last.chapterNumber) {
            await Chapter.findByIdAndUpdate(parent._id, { $inc: { canonicalBranchCounter: -1 } }, { session });
        }
        return;
    }

    if (chapter.branchType === 'fanfiction' && parent.fanfictionBranchCounter > 0) {
        const last = fanfictionBranchNumber(parent, parent.fanfictionBranchCounter);
        if (chapter.chapterNumber === last.chapterNumber) {
            await Chapter.findByIdAndUpdate(parent._id, { $inc: { fanfictionBranchCounter: -1 } }, { session });
        }
    }
}

/** Remove the engagement a chapter accumulated, including votes on its comments. */
async function deleteChapterEngagement(chapterId: mongoose.Types.ObjectId, session: mongoose.ClientSession) {
    await Like.deleteMany({ targetType: 'chapter', target: chapterId }).session(session);
    await Bookmark.deleteMany({ targetType: 'chapter', target: chapterId }).session(session);

    const commentFilter = { targetType: 'chapter' as const, targetId: chapterId };
    // Votes are keyed by comment id, so deleting the comments alone orphans them
    // permanently. The story-delete cascade already did this; this one did not.
    const commentDocs = await Comment.find(commentFilter).select('_id').session(session).lean();
    if (commentDocs.length > 0) {
        await CommentVote.deleteMany({
            comment: { $in: commentDocs.map((c) => c._id) },
        }).session(session);
    }
    await Comment.deleteMany(commentFilter).session(session);
}

/** Deletes a chapter (or withdraws a pending one). Only leaf chapters can go; root chapters never. */
export async function deleteChapter(idOrSlug: string, user: AuthUser): Promise<ChangedStory> {
    const query = await resolveChapterFilter(idOrSlug);

    const outcome = await runInTransaction<DeleteOutcome>(async (session) => {
        const chapter = await Chapter.findOne(query).session(session);
        if (!chapter) {
            throw new HttpError(404, 'Chapter not found');
        }

        const story = await Story.findById(chapter.story).select('author slug').session(session).lean();
        if (!story) {
            throw new HttpError(404, 'Story not found');
        }

        const storyId = chapter.story as mongoose.Types.ObjectId;
        const isStoryAuthor = sameId(story.author, user._id);
        const isChapterAuthor = sameId(chapter.author, user._id);

        if (chapter.branchType === 'pending') {
            if (!isChapterAuthor && !isStoryAuthor) {
                throw new HttpError(403, 'Not authorized to delete this pending chapter');
            }

            const children = await Chapter.countDocuments({ parentChapter: chapter._id }).session(session);
            if (children > 0) {
                throw new HttpError(400, 'Cannot delete a chapter that has children');
            }

            await MergeRequest.findOneAndUpdate(
                { chapter: chapter._id, status: 'pending' },
                {
                    status: 'rejected',
                    reviewNotes: isChapterAuthor ? 'Submission withdrawn' : 'Removed by story author',
                    decidedAt: new Date(),
                },
                { session },
            );

            await Chapter.deleteOne({ _id: chapter._id }).session(session);

            return {
                storyId,
                storySlug: story.slug,
                rejectedSubmitters: [],
                deletedAuthor: isChapterAuthor
                    ? null
                    : {
                          author: chapter.author as mongoose.Types.ObjectId,
                          chapterTitle: chapter.title,
                          message: 'Your pending submission was removed by the story author.',
                      },
            };
        }

        if (!chapter.parentChapter) {
            throw new HttpError(400, 'Root chapters cannot be deleted');
        }

        if (!canManageBranch(chapter.branchType, isStoryAuthor, isChapterAuthor)) {
            throw new HttpError(403, 'Not authorized to delete this chapter');
        }

        // Pending children are submissions, not published branches: reject
        // them rather than blocking the delete on their existence.
        const pendingChildren = await Chapter.find({
            parentChapter: chapter._id,
            branchType: 'pending',
        }).session(session);

        const rejectedSubmitters: DeleteOutcome['rejectedSubmitters'] = [];
        for (const pendingChapter of pendingChildren) {
            await MergeRequest.findOneAndUpdate(
                { chapter: pendingChapter._id, status: 'pending' },
                { status: 'rejected', reviewNotes: 'Parent chapter deleted', decidedAt: new Date() },
                { session },
            );
            rejectedSubmitters.push({
                submitter: pendingChapter.author as mongoose.Types.ObjectId,
                chapterTitle: pendingChapter.title,
            });
            await Chapter.deleteOne({ _id: pendingChapter._id }).session(session);
        }

        const remainingChildren = await Chapter.countDocuments({ parentChapter: chapter._id }).session(session);
        if (remainingChildren > 0) {
            throw new HttpError(400, 'Cannot delete a chapter that has children');
        }

        if (!chapter.isArchived) {
            await Story.findByIdAndUpdate(
                chapter.story,
                { $inc: { 'stats.totalChapters': -1, 'stats.totalBranches': -1 } },
                { session },
            );
        }

        await rewindParentBranchCounter(chapter, session);
        await Chapter.deleteOne({ _id: chapter._id }).session(session);
        await deleteChapterEngagement(chapter._id, session);

        return {
            storyId,
            storySlug: story.slug,
            rejectedSubmitters,
            deletedAuthor: isChapterAuthor
                ? null
                : {
                      author: chapter.author as mongoose.Types.ObjectId,
                      chapterTitle: chapter.title,
                      message: 'Your chapter was deleted by the story author.',
                  },
        };
    });

    await notifyBestEffort(
        outcome.rejectedSubmitters.map((n) => ({
            user: n.submitter,
            type: 'merge_request_rejected',
            title: '❌ Your Merge Request Was Rejected',
            message: `Your chapter "${n.chapterTitle}" was not accepted because its parent was deleted.`,
            metadata: { storyId: outcome.storyId },
        })),
        'chapter delete: rejected submissions',
    );

    await notifyBestEffort(
        outcome.deletedAuthor
            ? [
                  {
                      user: outcome.deletedAuthor.author,
                      type: 'chapter_deleted',
                      title: 'Chapter Deleted',
                      message: `${outcome.deletedAuthor.message} "${outcome.deletedAuthor.chapterTitle}".`,
                      metadata: { storyId: outcome.storyId },
                  },
              ]
            : [],
        'chapter delete: author notice',
    );

    return { storyId: outcome.storyId.toString(), storySlug: outcome.storySlug };
}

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

/** Archives a chapter and its subtree. Null when it was already archived (nothing to purge). */
export async function archiveChapter(idOrSlug: string, user: AuthUser): Promise<ChangedStory | null> {
    const query = await resolveChapterFilter(idOrSlug);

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

        const isStoryAuthor = sameId(story.author, user._id);
        const isChapterAuthor = sameId(chapter.author, user._id);
        if (!canManageBranch(chapter.branchType, isStoryAuthor, isChapterAuthor)) {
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
                session,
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
                { session },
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
                { session },
            );
        }

        const authorDocs = await Chapter.find({ _id: { $in: subtreeIds } })
            .select('author')
            .session(session)
            .lean();
        const archivedAuthorIds = Array.from(
            new Set(
                authorDocs
                    .map((doc) => doc.author?.toString())
                    .filter((authorId): authorId is string => Boolean(authorId))
                    .filter((authorId) => authorId !== user._id.toString()),
            ),
        );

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
    if (!outcome) return null;

    await notifyBestEffort(
        outcome.releasedSubmitters.map((n) => ({
            user: n.submitter,
            type: 'merge_request_rejected',
            title: '❌ Your Merge Request Was Rejected',
            message: `Your chapter "${n.chapterTitle}" was not accepted because its parent was archived. It is now published as archived fan-fiction.`,
            metadata: { storyId: outcome.storyId, storyTitle: outcome.storyTitle },
        })),
        'chapter archive: released submissions',
    );

    await notifyBestEffort(
        outcome.archivedAuthorIds.map((authorId) => ({
            user: new mongoose.Types.ObjectId(authorId),
            type: 'chapter_archived',
            title: 'Chapter Archived',
            message: `A chapter branch you contributed to in "${outcome.storyTitle || 'a story'}" was archived.`,
            metadata: { storyId: outcome.storyId },
        })),
        'chapter archive: subtree authors',
    );

    return { storyId: outcome.storyId.toString(), storySlug: outcome.storySlug };
}

/** `null` means it was not archived to begin with: idempotent success. */
type UnarchiveOutcome = {
    storyId: mongoose.Types.ObjectId;
    storySlug: string;
    storyTitle: string | null;
    restoredAuthorIds: string[];
} | null;

/** Restores a chapter and the descendants archived along with it. Null when it was not archived. */
export async function unarchiveChapter(idOrSlug: string, user: AuthUser): Promise<ChangedStory | null> {
    const query = await resolveChapterFilter(idOrSlug);

    const outcome = await runInTransaction<UnarchiveOutcome>(async (session) => {
        const chapter = await Chapter.findOne(query).session(session);
        if (!chapter) {
            throw new HttpError(404, 'Chapter not found');
        }
        if (chapter.branchType === 'pending') {
            throw new HttpError(400, 'Pending chapters cannot be unarchived directly');
        }
        if (!chapter.parentChapter) {
            throw new HttpError(400, 'Root chapters cannot be unarchived');
        }
        if (!chapter.isArchived) {
            return null;
        }

        // Restoring under a still-archived parent would produce a chapter
        // that is visible but unreachable from the story.
        const parent = await Chapter.findById(chapter.parentChapter).session(session);
        if (parent?.isArchived) {
            throw new HttpError(409, 'Parent chapter is archived');
        }

        const story = await Story.findById(chapter.story).select('author title slug').session(session).lean();
        if (!story) {
            throw new HttpError(404, 'Story not found');
        }

        const isStoryAuthor = sameId(story.author, user._id);
        const isChapterAuthor = sameId(chapter.author, user._id);
        if (!canManageBranch(chapter.branchType, isStoryAuthor, isChapterAuthor)) {
            throw new HttpError(403, 'Not authorized to unarchive this chapter');
        }

        const storyId = chapter.story as mongoose.Types.ObjectId;
        const subtreeIds = await collectSubtreeIds(chapter._id, session, { skipExplicitlyArchived: true });

        // Descendants archived in their own right stay archived; only the
        // ones swept up by this chapter's archival come back, plus the
        // explicitly targeted chapter itself.
        const restoredFilter = {
            _id: { $in: subtreeIds },
            isArchived: true,
            $or: [{ archivedExplicit: { $ne: true } }, { _id: chapter._id }],
        };

        const countToAdd = await Chapter.countDocuments({
            ...restoredFilter,
            branchType: { $in: ['canonical', 'fanfiction'] },
        }).session(session);

        const restoredAuthorDocs = await Chapter.find(restoredFilter).select('author').session(session).lean();

        const restoredAuthorIds = Array.from(
            new Set(
                restoredAuthorDocs
                    .map((doc) => doc.author?.toString())
                    .filter((authorId): authorId is string => Boolean(authorId))
                    .filter((authorId) => authorId !== user._id.toString()),
            ),
        );

        if (countToAdd > 0) {
            await Story.findByIdAndUpdate(
                chapter.story,
                { $inc: { 'stats.totalChapters': countToAdd, 'stats.totalBranches': countToAdd } },
                { session },
            );
        }

        await unarchiveSubtree(chapter._id, session);

        return { storyId, storySlug: story.slug, storyTitle: story.title ?? null, restoredAuthorIds };
    });

    if (!outcome) return null;

    await notifyBestEffort(
        outcome.restoredAuthorIds.map((authorId) => ({
            user: new mongoose.Types.ObjectId(authorId),
            type: 'chapter_unarchived',
            title: 'Chapter Unarchived',
            message: `A chapter branch you contributed to in "${outcome.storyTitle || 'a story'}" was unarchived and is visible again.`,
            metadata: { storyId: outcome.storyId },
        })),
        'chapter unarchive: subtree authors',
    );

    return { storyId: outcome.storyId.toString(), storySlug: outcome.storySlug };
}

/**
 * Story author adopts a fan-fiction chapter (and the fan-fiction path leading
 * to it) into canon.
 *
 * Numbers are left as they are. This route used to re-number the promoted
 * chapter ("3.A" -> "3.1") while `promoteLineageToCanonical` left its ancestors
 * and every descendant on their old letter-suffixed numbers, so one promotion
 * produced a path whose numbers no longer described it. The number is the
 * chapter's address; canon is its `branchType`.
 */
export async function promoteChapter(idOrSlug: string, user: AuthUser): Promise<ChangedStory> {
    const query = await resolveChapterFilter(idOrSlug);

    const outcome = await runInTransaction(async (session) => {
        const chapter = await Chapter.findOne(query).session(session);
        if (!chapter) {
            throw new HttpError(404, 'Chapter not found');
        }
        if (chapter.branchType !== 'fanfiction') {
            throw new HttpError(400, 'Only fan-fiction chapters can be promoted to canon');
        }
        if (chapter.isArchived || (await hasArchivedAncestor(chapter._id, session))) {
            throw new HttpError(400, 'Archived chapters must be unarchived before promotion');
        }

        const story = await Story.findById(chapter.story).select('author slug title').session(session);
        if (!story) {
            throw new HttpError(404, 'Story not found');
        }
        if (!sameId(story.author, user._id)) {
            throw new HttpError(403, 'Only the story author can promote to canon');
        }

        const promoted = await promoteLineageToCanonical(chapter._id, story.author, session);
        return { promoted, story };
    });

    await notifyBestEffort(
        promotionNotifications(outcome.promoted, {
            storyId: outcome.story._id,
            storyTitle: outcome.story.title,
            promotedBy: user._id,
        }),
        'chapter promote',
    );

    return { storyId: outcome.story._id.toString(), storySlug: outcome.story.slug };
}
