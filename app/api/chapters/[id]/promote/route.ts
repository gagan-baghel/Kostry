import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { promoteLineageToCanonical, promotionNotifications } from '@/lib/utils/branching';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { hasArchivedAncestor } from '@/lib/utils/archive';
import { notifyBestEffort } from '@/lib/api/notify';
import { revalidateStory } from '@/lib/cache-tags';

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
export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:promote', limit: 20, windowMs: 60_000 },
            'Too many promotion requests. Please slow down.'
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

        const outcome = await runInTransaction(async (session) => {
            const chapter = await Chapter.findOne(query).session(session);
            if (!chapter) {
                throw new HttpError(404, 'Chapter not found');
            }
            if (chapter.branchType !== 'fanfiction') {
                throw new HttpError(400, 'Only fan-fiction chapters can be promoted to canon');
            }
            if (chapter.isArchived || await hasArchivedAncestor(chapter._id, session)) {
                throw new HttpError(400, 'Archived chapters must be unarchived before promotion');
            }

            const story = await Story.findById(chapter.story).select('author slug title').session(session);
            if (!story) {
                throw new HttpError(404, 'Story not found');
            }
            if (story.author.toString() !== user._id.toString()) {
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
            'chapter promote'
        );

        revalidateStory({ storyId: outcome.story._id.toString(), storySlug: outcome.story.slug });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Promote to canon error:', error);
        return handleApiError(error, 'Failed to promote chapter');
    }
}
