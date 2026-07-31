import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revalidateStory } from '@/lib/cache-tags';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import MergeRequest from '@/lib/models/MergeRequest';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { validateStringField } from '@/lib/api/validation';
import { checkRateLimit } from '@/lib/rate-limit';

async function buildUniqueSlug(params: {
    storyId: string;
    baseSlug: string;
    session: mongoose.ClientSession;
}) {
    let slug = params.baseSlug;
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const exists = await Chapter.findOne(
            { story: params.storyId, slug },
            undefined,
            { session: params.session }
        ).lean();
        if (!exists) {
            return slug;
        }
        slug = `${params.baseSlug}-${attempt + 1}`;
    }
    return `${params.baseSlug}-${Date.now()}`;
}

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'merge-requests:reject',
            limit: 30,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many merge actions. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();
        const { id } = await context.params;

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        let reviewNotes = '';

        try {
            const body = await request.json();
            reviewNotes = body.reviewNotes;
        } catch {
            // Body is optional
        }

        if (reviewNotes) {
            const reviewCheck = validateStringField(reviewNotes, { field: 'Review notes', max: 1000, allowEmpty: true });
            if (!reviewCheck.ok) {
                return NextResponse.json({ error: reviewCheck.error }, { status: 400 });
            }
            reviewNotes = reviewCheck.value;
        }

        const mergeRequest = await MergeRequest.findById(id);

        if (!mergeRequest) {
            return NextResponse.json(
                { error: 'Merge request not found' },
                { status: 404 }
            );
        }

        if (mergeRequest.status !== 'pending') {
            return NextResponse.json(
                { error: 'Merge request already processed' },
                { status: 400 }
            );
        }

        const chapter = await Chapter.findById(mergeRequest.chapter);
        const parentChapter = await Chapter.findById(mergeRequest.targetParent);

        if (!chapter || !parentChapter) {
            return NextResponse.json(
                { error: 'Chapter not found' },
                { status: 404 }
            );
        }

        if (chapter.branchType !== 'pending') {
            return NextResponse.json(
                { error: 'This submission has already been processed.' },
                { status: 400 }
            );
        }

        // Check if user is the branch owner
        if (parentChapter.branchOwner.toString() !== user._id.toString()) {
            return NextResponse.json(
                { error: 'Only the branch owner can reject merge requests' },
                { status: 403 }
            );
        }

        // Retry loop to handle race conditions in fan-fiction branch assignment
        const MAX_RETRIES = 3;
        let retries = 0;
        let updatedChapter = null;

        while (retries < MAX_RETRIES && !updatedChapter) {
            const session = await mongoose.startSession();
            try {
                await session.startTransaction();

                // Ensure chapter is still pending inside the transaction
                const pendingChapter = await Chapter.findById(mergeRequest.chapter).session(session);
                if (!pendingChapter || pendingChapter.branchType !== 'pending') {
                    throw new Error('Submission has already been processed');
                }

                // Get next fan-fiction branch info (recalculated on each retry)
                const { getNextFanfictionBranch } = await import('@/lib/utils/branching');
                const branchInfo = await getNextFanfictionBranch(
                    mergeRequest.targetParent as mongoose.Types.ObjectId,
                    chapter.story,
                    session
                );

                // Update slug to be permanent
                const { slugify } = await import('@/lib/utils/slugify');
                const story = await (await import('@/lib/models/Story')).default.findById(chapter.story).session(session);
                const baseSlug = `${story?.slug || 'story'}-${slugify(chapter.title)}`;
                const newSlug = await buildUniqueSlug({
                    storyId: chapter.story.toString(),
                    baseSlug,
                    session,
                });

                // Update chapter to fan-fiction
                pendingChapter.chapterNumber = branchInfo.chapterNumber;
                pendingChapter.baseChapterNumber = branchInfo.baseChapterNumber;
                pendingChapter.branchId = branchInfo.branchId;
                pendingChapter.branchType = 'fanfiction';
                pendingChapter.branchOwner = pendingChapter.author; // Contributor owns their fan-fiction branch
                pendingChapter.slug = newSlug;

                await pendingChapter.save({ session });
                updatedChapter = pendingChapter;

                // Update parent chapter atomically (lock + increment continuations + backfill)
                const updateFields: {
                    $inc: { 'stats.continuations': number };
                    $set: { isLocked: boolean; baseChapterNumber?: number };
                } = {
                    $inc: { 'stats.continuations': 1 },
                    $set: { isLocked: true }
                };

                // Backfill baseChapterNumber if missing (legacy data)
                if (parentChapter.baseChapterNumber === undefined) {
                    updateFields.$set.baseChapterNumber = parseInt(parentChapter.chapterNumber) || 0;
                }

                await Chapter.findByIdAndUpdate(mergeRequest.targetParent, updateFields, { session });

                // Update merge request status
                await MergeRequest.findByIdAndUpdate(id, {
                    status: 'rejected',
                    reviewNotes,
                    decidedAt: new Date()
                }, { session });

                // Update story stats atomically (increment total chapters and branches)
                await (await import('@/lib/models/Story')).default.findByIdAndUpdate(chapter.story, {
                    $inc: {
                        'stats.totalChapters': 1,
                        'stats.totalBranches': 1
                    }
                }, { session });

                await session.commitTransaction();
            } catch (error: unknown) {
                await session.abortTransaction();
                // MongoDB duplicate key error (race condition)
                const mongoError = error as { code?: number; hasErrorLabel?: (label: string) => boolean };
                if ((mongoError.code === 11000 || mongoError.hasErrorLabel?.('TransientTransactionError')) && retries < MAX_RETRIES - 1) {
                    retries++;
                    await session.endSession();
                    continue;
                }
                await session.endSession();
                throw error;
            } finally {
                await session.endSession();
            }
        }

        if (!updatedChapter) {
            return NextResponse.json(
                { error: 'Failed to reject merge request after retries' },
                { status: 500 }
            );
        }

        revalidatePath('/dashboard/merge-requests');
        // Rejecting publishes the chapter as an alternate branch, so it becomes
        // publicly visible on the branch map and the parent chapter page.
        revalidateStory({ storyId: mergeRequest.story?.toString() });

        // Non-blocking notification to submitter
        try {
            if (mergeRequest.submitter.toString() !== user._id.toString()) {
                const Notification = (await import('@/lib/models/Notification')).default;
                const Story = (await import('@/lib/models/Story')).default;
                const story = await Story.findById(mergeRequest.story).select('title slug').lean();

                await Notification.create({
                    user: mergeRequest.submitter,
                    type: 'merge_request_rejected',
                    title: '❌ Your Merge Request Was Rejected',
                    message: `Your chapter "${updatedChapter.title}" was not accepted into "${story?.title || 'a story'}" and is now published as fan-fiction.`,
                    read: false,
                    metadata: {
                        storyId: mergeRequest.story,
                        chapterId: updatedChapter._id,
                        mergeRequestId: mergeRequest._id,
                        fromUserId: user._id,
                    },
                });
            }
        } catch (error) {
            console.error('Failed to create merge rejection notification (non-blocking):', error);
        }

        const populatedChapter = await Chapter.findById(chapter._id)
            .populate('author', 'username displayName avatar')
            .lean();

        // `mergeRequest` was fetched before the transaction updated it; reflect the
        // committed state in the response instead of returning the stale document.
        const rejectedMergeRequest = await MergeRequest.findById(id).lean();

        return NextResponse.json({
            message: 'Merge request rejected - chapter published as fan-fiction',
            chapter: populatedChapter,
            mergeRequest: rejectedMergeRequest ?? mergeRequest,
        });
    } catch (error: unknown) {
        console.error('Reject merge request error:', error);
        if (error instanceof Error) {
            if (error.message.includes('Submission has already been processed')) {
                return NextResponse.json({ error: error.message }, { status: 400 });
            }
            if (error.message.includes('Parent chapter not found')) {
                return NextResponse.json({ error: error.message }, { status: 404 });
            }
        }
        return handleApiError(error as any, 'Failed to reject merge request');
    }
}
