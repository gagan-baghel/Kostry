import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import MergeRequest from '@/lib/models/MergeRequest';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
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
            key: 'merge-requests:accept',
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
                { error: 'Only the branch owner can accept merge requests' },
                { status: 403 }
            );
        }

        // Transaction retry loop for transient failures
        const MAX_RETRIES = 3;
        let retries = 0;
        let updatedChapter = null;

        while (retries < MAX_RETRIES && !updatedChapter) {
            const session = await mongoose.startSession();

            try {
                await session.startTransaction();

                // STEP 1: Validate branch consistency (MUST be first step in transaction)
                const { validateBranchConsistency } = await import('@/lib/utils/branching');
                const { getNextCanonicalBranch } = await import('@/lib/utils/branching');

                // Get parent chapter within transaction
                const parent = await Chapter.findById(mergeRequest.targetParent).session(session);
                if (!parent) {
                    throw new Error('Parent chapter not found');
                }
                if (parent.isArchived) {
                    throw new Error('Parent chapter is archived');
                }

                const baseChapterNumber = (parent.baseChapterNumber || (parseInt(parent.chapterNumber) || 0)) + 1;
                const isValid = await validateBranchConsistency(chapter.story, baseChapterNumber, 'canonical');

                if (!isValid) {
                    throw new Error('Branch consistency validation failed: canonical numbering gap detected');
                }

                // STEP 2: Ensure chapter is still pending inside the transaction
                const pendingChapter = await Chapter.findById(mergeRequest.chapter).session(session);
                if (!pendingChapter || pendingChapter.branchType !== 'pending') {
                    throw new Error('Submission has already been processed');
                }

                // STEP 3: Get next canonical branch ID (atomic counter increment on parent)
                // CRITICAL: Do NOT recompute baseChapterNumber - rely ONLY on atomic counter result
                const branchInfo = await getNextCanonicalBranch(
                    mergeRequest.targetParent as mongoose.Types.ObjectId,
                    chapter.story,
                    session
                );

                // STEP 4: Update slug to be permanent
                const { slugify } = await import('@/lib/utils/slugify');
                const story = await (await import('@/lib/models/Story')).default.findById(chapter.story).session(session);
                const baseSlug = `${story?.slug || 'story'}-${slugify(chapter.title)}`;
                const newSlug = await buildUniqueSlug({
                    storyId: chapter.story.toString(),
                    baseSlug,
                    session,
                });

                // STEP 5: Update chapter to canonical (using ONLY atomic counter result)
                await Chapter.findByIdAndUpdate(
                    chapter._id,
                    {
                        $set: {
                            chapterNumber: branchInfo.chapterNumber,
                            baseChapterNumber: branchInfo.baseChapterNumber, // From atomic counter ONLY
                            branchId: branchInfo.branchId,
                            branchType: 'canonical',
                            branchOwner: parentChapter.branchOwner,
                            slug: newSlug,
                        }
                    },
                    { session }
                );

                // STEP 6: Update parent chapter stats
                await Chapter.findByIdAndUpdate(
                    mergeRequest.targetParent,
                    {
                        $inc: { 'stats.continuations': 1 },
                        $set: { isLocked: true }
                    },
                    { session }
                );

                // STEP 7: Update merge request status
                await MergeRequest.findByIdAndUpdate(
                    mergeRequest._id,
                    {
                        $set: {
                            status: 'accepted',
                            decidedAt: new Date()
                        }
                    },
                    { session }
                );

                // STEP 8: Update story stats
                await (await import('@/lib/models/Story')).default.findByIdAndUpdate(
                    chapter.story,
                    { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
                    { session }
                );

                // Commit transaction
                await session.commitTransaction();
                updatedChapter = await Chapter.findById(chapter._id);

            } catch (error: unknown) {
                // Rollback transaction on any error
                await session.abortTransaction();

                // MongoDB duplicate key error or transient transaction error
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
                { error: 'Failed to accept merge request after retries' },
                { status: 500 }
            );
        }

        revalidatePath('/dashboard/merge-requests');

        // Non-blocking notification to submitter
        try {
            if (mergeRequest.submitter.toString() !== user._id.toString()) {
                const Notification = (await import('@/lib/models/Notification')).default;
                const Story = (await import('@/lib/models/Story')).default;
                const story = await Story.findById(mergeRequest.story).select('title slug').lean();

                await Notification.create({
                    user: mergeRequest.submitter,
                    type: 'merge_request_accepted',
                    title: '✅ Your Merge Request Was Accepted',
                    message: `Your chapter "${updatedChapter.title}" was accepted into "${story?.title || 'a story'}" and is now official canon.`,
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
            console.error('Failed to create merge acceptance notification (non-blocking):', error);
        }

        const populatedChapter = await Chapter.findById(updatedChapter._id)
            .populate('author', 'username displayName avatar')
            .lean();

        return NextResponse.json({
            message: 'Merge request accepted',
            chapter: populatedChapter,
            mergeRequest,
        });
    } catch (error: unknown) {
        console.error('Accept merge request error:', error);
        if (error instanceof Error) {
            if (error.message.includes('Submission has already been processed')) {
                return NextResponse.json({ error: error.message }, { status: 400 });
            }
            if (error.message.includes('Parent chapter not found')) {
                return NextResponse.json({ error: error.message }, { status: 404 });
            }
            if (error.message.includes('Parent chapter is archived')) {
                return NextResponse.json({ error: error.message }, { status: 409 });
            }
            if (error.message.includes('Branch consistency validation failed')) {
                return NextResponse.json({ error: error.message }, { status: 409 });
            }
        }
        return handleApiError(error as any, 'Failed to accept merge request');
    }
}
