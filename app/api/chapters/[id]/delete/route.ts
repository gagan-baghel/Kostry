import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import MergeRequest from '@/lib/models/MergeRequest';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import Story from '@/lib/models/Story';
import { toBase26 } from '@/lib/utils/branching';
import { getAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort } from '@/lib/api/notify';
import { revalidateStory } from '@/lib/cache-tags';

/** Everything the transaction learned that the response and notifications need. */
type DeleteOutcome = {
    storyId: mongoose.Types.ObjectId;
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

    const parentNumStr = parent.chapterNumber.toString();
    const firstDotIndex = parentNumStr.indexOf('.');
    const suffix = firstDotIndex !== -1 ? parentNumStr.substring(firstDotIndex) : '';
    const base = chapter.baseChapterNumber || (parseInt(chapter.chapterNumber) || 0);
    const parentBase = (parent.baseChapterNumber || (parseInt(parent.chapterNumber) || 0)) + 1;

    if (base !== parentBase) return;

    if (chapter.branchType === 'canonical' && parent.canonicalBranchCounter > 0) {
        const expectedLast = parent.canonicalBranchCounter;
        const expectedChapterNumber = expectedLast === 1
            ? `${base}${suffix}`
            : `${base}${suffix}.${expectedLast - 1}`;
        if (chapter.chapterNumber === expectedChapterNumber) {
            await Chapter.findByIdAndUpdate(
                parent._id,
                { $inc: { canonicalBranchCounter: -1 } },
                { session }
            );
        }
        return;
    }

    if (chapter.branchType === 'fanfiction' && parent.fanfictionBranchCounter > 0) {
        const expectedLast = parent.fanfictionBranchCounter;
        const expectedChapterNumber = `${base}${suffix}.${toBase26(expectedLast - 1)}`;
        if (chapter.chapterNumber === expectedChapterNumber) {
            await Chapter.findByIdAndUpdate(
                parent._id,
                { $inc: { fanfictionBranchCounter: -1 } },
                { session }
            );
        }
    }
}

/** Remove the engagement a chapter accumulated, including votes on its comments. */
async function deleteChapterEngagement(
    chapterId: mongoose.Types.ObjectId,
    session: mongoose.ClientSession
) {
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

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:delete', limit: 20, windowMs: 60_000 },
            'Too many delete requests. Please slow down.'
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

        const outcome = await runInTransaction<DeleteOutcome>(async (session) => {
            const chapter = await Chapter.findOne(query).session(session);
            if (!chapter) {
                throw new HttpError(404, 'Chapter not found');
            }

            const story = await Story.findById(chapter.story).select('author').session(session).lean();
            if (!story) {
                throw new HttpError(404, 'Story not found');
            }

            const storyId = chapter.story as mongoose.Types.ObjectId;
            const isStoryAuthor = story.author.toString() === user._id.toString();
            const isChapterAuthor = chapter.author.toString() === user._id.toString();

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
                    { session }
                );

                await Chapter.deleteOne({ _id: chapter._id }).session(session);

                return {
                    storyId,
                    rejectedSubmitters: [],
                    deletedAuthor: isChapterAuthor ? null : {
                        author: chapter.author as mongoose.Types.ObjectId,
                        chapterTitle: chapter.title,
                        message: 'Your pending submission was removed by the story author.',
                    },
                };
            }

            if (!chapter.parentChapter) {
                throw new HttpError(400, 'Root chapters cannot be deleted');
            }

            const canDelete =
                (chapter.branchType === 'canonical' && isStoryAuthor) ||
                (chapter.branchType === 'fanfiction' && isChapterAuthor);

            if (!canDelete) {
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
                    { session }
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
                    { session }
                );
            }

            await rewindParentBranchCounter(chapter, session);
            await Chapter.deleteOne({ _id: chapter._id }).session(session);
            await deleteChapterEngagement(chapter._id, session);

            return {
                storyId,
                rejectedSubmitters,
                deletedAuthor: isChapterAuthor ? null : {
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
            'chapter delete: rejected submissions'
        );

        await notifyBestEffort(
            outcome.deletedAuthor ? [{
                user: outcome.deletedAuthor.author,
                type: 'merge_request_rejected',
                title: 'Chapter Deleted',
                message: `${outcome.deletedAuthor.message} "${outcome.deletedAuthor.chapterTitle}".`,
                metadata: { storyId: outcome.storyId },
            }] : [],
            'chapter delete: author notice'
        );

        // Every successful delete changes the story page and the branch map.
        // This used to be keyed off the notification target, which is only set
        // when the story author deletes someone *else's* chapter — so deleting
        // your own purged nothing and the chapter stayed live in cache.
        revalidateStory({ storyId: outcome.storyId.toString() });

        return NextResponse.json({ success: true, deleted: true });
    } catch (error: any) {
        console.error('Delete chapter error:', error);
        return handleApiError(error, 'Failed to delete chapter');
    }
}
