import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { resolveChapterFilter } from '@/lib/api/chapter-lookup';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { notifyBestEffort } from '@/lib/api/notify';
import { revalidateStory } from '@/lib/cache-tags';
import { collectSubtreeIds, unarchiveSubtree } from '@/lib/utils/archive';

/** `null` means it was not archived to begin with: idempotent success. */
type UnarchiveOutcome = {
    storyId: mongoose.Types.ObjectId;
    storySlug: string;
    storyTitle: string | null;
    restoredAuthorIds: string[];
} | null;

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:unarchive', limit: 20, windowMs: 60_000 },
            'Too many unarchive requests. Please slow down.'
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

            const isStoryAuthor = story.author.toString() === user._id.toString();
            const isChapterAuthor = chapter.author.toString() === user._id.toString();
            const canUnarchive =
                (chapter.branchType === 'canonical' && isStoryAuthor) ||
                (chapter.branchType === 'fanfiction' && isChapterAuthor);

            if (!canUnarchive) {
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
                $or: [
                    { archivedExplicit: { $ne: true } },
                    { _id: chapter._id },
                ],
            };

            const countToAdd = await Chapter.countDocuments({
                ...restoredFilter,
                branchType: { $in: ['canonical', 'fanfiction'] },
            }).session(session);

            const restoredAuthorDocs = await Chapter.find(restoredFilter)
                .select('author')
                .session(session)
                .lean();

            const restoredAuthorIds = Array.from(new Set(
                restoredAuthorDocs
                    .map((doc) => doc.author?.toString())
                    .filter((authorId): authorId is string => Boolean(authorId))
                    .filter((authorId) => authorId !== user._id.toString())
            ));

            if (countToAdd > 0) {
                await Story.findByIdAndUpdate(
                    chapter.story,
                    { $inc: { 'stats.totalChapters': countToAdd, 'stats.totalBranches': countToAdd } },
                    { session }
                );
            }

            await unarchiveSubtree(chapter._id, session);

            return { storyId, storySlug: story.slug, storyTitle: story.title ?? null, restoredAuthorIds };
        });

        if (!outcome) {
            return NextResponse.json({ success: true, unarchived: true });
        }

        await notifyBestEffort(
            outcome.restoredAuthorIds.map((authorId) => ({
                user: new mongoose.Types.ObjectId(authorId),
                type: 'chapter_unarchived',
                title: 'Chapter Unarchived',
                message: `A chapter branch you contributed to in "${outcome.storyTitle || 'a story'}" was unarchived and is visible again.`,
                metadata: { storyId: outcome.storyId },
            })),
            'chapter unarchive: subtree authors'
        );

        revalidateStory({ storyId: outcome.storyId.toString(), storySlug: outcome.storySlug });

        return NextResponse.json({ success: true, unarchived: true });
    } catch (error: any) {
        console.error('Unarchive chapter error:', error);
        return handleApiError(error, 'Failed to unarchive chapter');
    }
}
