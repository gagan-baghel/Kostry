import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import MergeRequest from '@/lib/models/MergeRequest';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import Comment from '@/lib/models/Comment';
import { toBase26 } from '@/lib/utils/branching';
import { getAuthUser } from '@/lib/middleware/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { revalidateStory } from '@/lib/cache-tags';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'chapters:delete',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many delete requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { id } = await context.params;
        const { isValidObjectId } = await import('mongoose');
        const query = isValidObjectId(id) ? { _id: id } : { slug: id };

        const session = await mongoose.startSession();
        let response: NextResponse | null = null;
        const pendingNotifications: Array<{ submitter: mongoose.Types.ObjectId; chapterTitle: string; storyId: mongoose.Types.ObjectId }> = [];
        let notifyAuthorId: mongoose.Types.ObjectId | null = null;
        let notifyMessage: string | null = null;
        let notifyStoryId: mongoose.Types.ObjectId | null = null;
        let notifyChapterTitle: string | null = null;

        await session.withTransaction(async () => {
            const chapter = await Chapter.findOne(query).session(session);
            if (!chapter) {
                response = NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
                await session.abortTransaction();
                return;
            }

            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findById(chapter.story).select('author').session(session).lean();
            if (!story) {
                response = NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
                await session.abortTransaction();
                return;
            }

            const isStoryAuthor = story.author.toString() === user._id.toString();
            const isChapterAuthor = chapter.author.toString() === user._id.toString();

            if (chapter.branchType === 'pending') {
                const canDeletePending = isChapterAuthor || isStoryAuthor;
                if (!canDeletePending) {
                    response = NextResponse.json(
                        { error: 'Not authorized to delete this pending chapter' },
                        { status: 403 }
                    );
                    await session.abortTransaction();
                    return;
                }

                const pendingChildren = await Chapter.countDocuments({ parentChapter: chapter._id }).session(session);
                if (pendingChildren > 0) {
                    response = NextResponse.json(
                        { error: 'Cannot delete a chapter that has children' },
                        { status: 400 }
                    );
                    await session.abortTransaction();
                    return;
                }

                await MergeRequest.findOneAndUpdate(
                    { chapter: chapter._id, status: 'pending' },
                    {
                        status: 'rejected',
                        reviewNotes: isChapterAuthor ? 'Submission withdrawn' : 'Removed by story author',
                        decidedAt: new Date()
                    },
                    { session }
                );

                await Chapter.deleteOne({ _id: chapter._id }).session(session);

                if (!isChapterAuthor) {
                    notifyAuthorId = chapter.author as mongoose.Types.ObjectId;
                    notifyMessage = 'Your pending submission was removed by the story author.';
                    notifyStoryId = chapter.story as mongoose.Types.ObjectId;
                    notifyChapterTitle = chapter.title;
                }

                return;
            }

            if (!chapter.parentChapter) {
                response = NextResponse.json(
                    { error: 'Root chapters cannot be deleted' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }

            const canDelete =
                (chapter.branchType === 'canonical' && isStoryAuthor) ||
                (chapter.branchType === 'fanfiction' && isChapterAuthor);

            if (!canDelete) {
                response = NextResponse.json(
                    { error: 'Not authorized to delete this chapter' },
                    { status: 403 }
                );
                await session.abortTransaction();
                return;
            }

            const pendingChildren = await Chapter.find({ parentChapter: chapter._id, branchType: 'pending' }).session(session);
            for (const pendingChapter of pendingChildren) {
                await MergeRequest.findOneAndUpdate(
                    { chapter: pendingChapter._id, status: 'pending' },
                    { status: 'rejected', reviewNotes: 'Parent chapter deleted', decidedAt: new Date() },
                    { session }
                );
                pendingNotifications.push({
                    submitter: pendingChapter.author as mongoose.Types.ObjectId,
                    chapterTitle: pendingChapter.title,
                    storyId: chapter.story as mongoose.Types.ObjectId,
                });
                await Chapter.deleteOne({ _id: pendingChapter._id }).session(session);
            }

            const remainingChildren = await Chapter.countDocuments({ parentChapter: chapter._id }).session(session);
            if (remainingChildren > 0) {
                response = NextResponse.json(
                    { error: 'Cannot delete a chapter that has children' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }

            if (!chapter.isArchived) {
                const StoryModel = (await import('@/lib/models/Story')).default;
                await StoryModel.findByIdAndUpdate(
                    chapter.story,
                    { $inc: { 'stats.totalChapters': -1, 'stats.totalBranches': -1 } },
                    { session }
                );
            }

            if (chapter.parentChapter) {
                const parent = await Chapter.findById(chapter.parentChapter).session(session);
                if (parent) {
                    const parentNumStr = parent.chapterNumber.toString();
                    const firstDotIndex = parentNumStr.indexOf('.');
                    const suffix = firstDotIndex !== -1 ? parentNumStr.substring(firstDotIndex) : '';
                    const base = chapter.baseChapterNumber || (parseInt(chapter.chapterNumber) || 0);
                    const parentBase = (parent.baseChapterNumber || (parseInt(parent.chapterNumber) || 0)) + 1;

                    if (chapter.branchType === 'canonical' && parent.canonicalBranchCounter > 0) {
                        const expectedLast = parent.canonicalBranchCounter;
                        const expectedChapterNumber = expectedLast === 1
                            ? `${base}${suffix}`
                            : `${base}${suffix}.${expectedLast - 1}`;
                        if (base === parentBase && chapter.chapterNumber === expectedChapterNumber) {
                            await Chapter.findByIdAndUpdate(
                                parent._id,
                                { $inc: { canonicalBranchCounter: -1 } },
                                { session }
                            );
                        }
                    }

                    if (chapter.branchType === 'fanfiction' && parent.fanfictionBranchCounter > 0) {
                        const expectedLast = parent.fanfictionBranchCounter;
                        const expectedChapterNumber = `${base}${suffix}.${toBase26(expectedLast - 1)}`;
                        if (base === parentBase && chapter.chapterNumber === expectedChapterNumber) {
                            await Chapter.findByIdAndUpdate(
                                parent._id,
                                { $inc: { fanfictionBranchCounter: -1 } },
                                { session }
                            );
                        }
                    }
                }
            }

            await Chapter.deleteOne({ _id: chapter._id }).session(session);

            await Like.deleteMany({
                targetType: 'chapter',
                target: chapter._id,
            }).session(session);
            await Bookmark.deleteMany({
                targetType: 'chapter',
                target: chapter._id,
            }).session(session);
            await Comment.deleteMany({
                targetType: 'chapter',
                targetId: chapter._id.toString()
            }).session(session);

            if (!isChapterAuthor) {
                notifyAuthorId = chapter.author as mongoose.Types.ObjectId;
                notifyMessage = 'Your chapter was deleted by the story author.';
                notifyStoryId = chapter.story as mongoose.Types.ObjectId;
                notifyChapterTitle = chapter.title;
            }
        });

        if (response) return response;

        if (pendingNotifications.length > 0) {
            try {
                const Notification = (await import('@/lib/models/Notification')).default;
                await Notification.insertMany(
                    pendingNotifications.map(n => ({
                        user: n.submitter,
                        type: 'merge_request_rejected',
                        title: '❌ Your Merge Request Was Rejected',
                        message: `Your chapter "${n.chapterTitle}" was not accepted because its parent was deleted.`,
                        read: false,
                        metadata: {
                            storyId: n.storyId,
                        },
                    }))
                );
            } catch (error) {
                console.error('Failed to notify pending submitters (non-blocking):', error);
            }
        }

        if (notifyAuthorId && notifyMessage && notifyStoryId && notifyChapterTitle) {
            try {
                const Notification = (await import('@/lib/models/Notification')).default;
                await Notification.create({
                    user: notifyAuthorId,
                    type: 'merge_request_rejected',
                    title: 'Chapter Deleted',
                    message: `${notifyMessage} "${notifyChapterTitle}".`,
                    read: false,
                    metadata: {
                        storyId: notifyStoryId,
                    },
                });
            } catch (error) {
                console.error('Failed to create delete notification (non-blocking):', error);
            }
        }

        revalidateStory({ storyId: (notifyStoryId as mongoose.Types.ObjectId | null)?.toString() ?? null });

        return NextResponse.json({ success: true, deleted: true });
    } catch (error: any) {
        console.error('Delete chapter error:', error);
        return handleApiError(error, 'Failed to delete chapter');
    }
}
