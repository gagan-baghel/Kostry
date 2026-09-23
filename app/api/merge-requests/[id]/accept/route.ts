import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revalidateStory } from '@/lib/cache-tags';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { buildUniqueSlug } from '@/lib/utils/build-unique-slug';
import { getNextCanonicalBranch } from '@/lib/utils/branching';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { slugify } from '@/lib/utils/slugify';
import { notifyBestEffort } from '@/lib/api/notify';
import { loadDecidableMergeRequest } from '@/lib/api/merge-request';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'merge-requests:accept', limit: 30, windowMs: 60_000 },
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

        const outcome = await runInTransaction(async (session) => {
            const { mergeRequest, chapter, parent, story } = await loadDecidableMergeRequest(id, user._id, session);

            if (parent.isArchived || await hasArchivedAncestor(parent._id, session)) {
                throw new HttpError(409, 'Parent chapter is archived');
            }

            const branchInfo = await getNextCanonicalBranch(parent._id, session);
            const slug = await buildUniqueSlug({
                storyId: chapter.story.toString(),
                baseSlug: `${story.slug || 'story'}-${slugify(chapter.title)}`,
                session,
            });

            chapter.set({
                ...branchInfo,
                branchType: 'canonical',
                branchOwner: parent.branchOwner,
                slug,
            });
            await chapter.save({ session });

            await Chapter.findByIdAndUpdate(
                parent._id,
                { $inc: { 'stats.continuations': 1 }, $set: { isLocked: true } },
                { session }
            );
            mergeRequest.set({ status: 'accepted', decidedAt: new Date() });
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
        // Accepting adds a chapter to the canonical mainline, which changes the
        // story page, the branch map and the parent's continuation list.
        revalidateStory({ storyId: outcome.storyId.toString(), storySlug: outcome.storySlug });

        if (outcome.submitter.toString() !== user._id.toString()) {
            await notifyBestEffort([{
                user: outcome.submitter,
                type: 'merge_request_accepted',
                title: '✅ Your Chapter Was Accepted',
                message: `Your chapter "${outcome.chapterTitle}" was accepted into "${outcome.storyTitle || 'a story'}" and is now part of the main story.`,
                metadata: {
                    storyId: outcome.storyId,
                    chapterId: outcome.chapterId,
                    mergeRequestId: outcome.mergeRequest._id,
                    fromUserId: user._id,
                },
            }], 'merge request accepted');
        }

        const populatedChapter = await Chapter.findById(outcome.chapterId)
            .populate('author', 'username displayName avatar')
            .lean();

        return NextResponse.json({
            message: 'Merge request accepted',
            chapter: populatedChapter,
            mergeRequest: outcome.mergeRequest,
        });
    } catch (error: unknown) {
        console.error('Accept merge request error:', error);
        return handleApiError(error as any, 'Failed to accept merge request');
    }
}
