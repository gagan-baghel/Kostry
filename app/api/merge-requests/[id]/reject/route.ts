import { readJsonObject } from '@/lib/api/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revalidateStory } from '@/lib/cache-tags';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { validateStringField } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { runInTransaction } from '@/lib/api/transaction';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { getNextFanfictionBranch } from '@/lib/utils/branching';
import { slugify } from '@/lib/utils/slugify';
import { notifyBestEffort } from '@/lib/api/notify';
import { loadDecidableMergeRequest } from '@/lib/api/merge-request';

/**
 * Rejecting does not delete the submission: it is published as the
 * contributor's own alternate (fan-fiction) branch, which they then own.
 */
export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'merge-requests:reject', limit: 30, windowMs: 60_000 },
            'Too many merge actions. Please slow down.'
        );
        if (limited) return limited;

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
            const body = await readJsonObject(request);
            if (body?.reviewNotes !== undefined) {
                const reviewCheck = validateStringField(body.reviewNotes, { field: 'Review notes', max: 1000, allowEmpty: true });
                if (!reviewCheck.ok) {
                    return NextResponse.json({ error: reviewCheck.error }, { status: 400 });
                }
                reviewNotes = reviewCheck.value;
            }
        } catch {
            // Body is optional
        }

        const outcome = await runInTransaction(async (session) => {
            const { mergeRequest, chapter, parent, story } = await loadDecidableMergeRequest(id, user._id, session);

            const branchInfo = await getNextFanfictionBranch(parent._id, session);
            const slug = await buildUniqueSlug({
                storyId: chapter.story.toString(),
                baseSlug: `${story.slug || 'story'}-${slugify(chapter.title)}`,
                session,
            });

            chapter.set({
                ...branchInfo,
                branchType: 'fanfiction',
                branchOwner: chapter.author, // The contributor owns their alternate branch
                slug,
            });
            await chapter.save({ session });

            await Chapter.findByIdAndUpdate(
                parent._id,
                { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } },
                { session }
            );
            mergeRequest.set({ status: 'rejected', reviewNotes, decidedAt: new Date() });
            await mergeRequest.save({ session });
            await Story.findByIdAndUpdate(
                chapter.story,
                { $inc: { 'stats.totalChapters': 1, 'stats.totalBranches': 1 } },
                { session }
            );

            return {
                chapterId: chapter._id,
                chapterTitle: chapter.title,
                submitter: mergeRequest.submitter,
                storyId: story._id,
                storySlug: story.slug,
                storyTitle: story.title,
                mergeRequest: mergeRequest.toObject(),
            };
        });

        revalidatePath('/dashboard/merge-requests');
        // Rejecting publishes the chapter as an alternate branch, so it becomes
        // publicly visible on the branch map and the parent chapter page.
        revalidateStory({ storyId: outcome.storyId.toString(), storySlug: outcome.storySlug });

        if (outcome.submitter.toString() !== user._id.toString()) {
            await notifyBestEffort([{
                user: outcome.submitter,
                type: 'merge_request_rejected',
                title: 'Your Chapter Was Published as an Alternate',
                message: `Your chapter "${outcome.chapterTitle}" was not added to the main story of "${outcome.storyTitle || 'a story'}". It is published as your own alternate branch, which you can keep extending.`,
                metadata: {
                    storyId: outcome.storyId,
                    chapterId: outcome.chapterId,
                    mergeRequestId: outcome.mergeRequest._id,
                    fromUserId: user._id,
                },
            }], 'merge request rejected');
        }

        const populatedChapter = await Chapter.findById(outcome.chapterId)
            .populate('author', 'username displayName avatar')
            .lean();

        return NextResponse.json({
            message: 'Merge request rejected - chapter published as fan-fiction',
            chapter: populatedChapter,
            mergeRequest: outcome.mergeRequest,
        });
    } catch (error: unknown) {
        console.error('Reject merge request error:', error);
        return handleApiError(error as any, 'Failed to reject merge request');
    }
}
