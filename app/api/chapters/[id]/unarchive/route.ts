import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { revalidateStory } from '@/lib/cache-tags';
import { collectSubtreeIds, unarchiveSubtree } from '@/lib/utils/archive';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'chapters:unarchive',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many unarchive requests. Please slow down.' },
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
        let unarchivedAuthorIds: string[] = [];
        let unarchiveStoryId: mongoose.Types.ObjectId | null = null;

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

            if (chapter.branchType === 'pending') {
                response = NextResponse.json(
                    { error: 'Pending chapters cannot be unarchived directly' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }
            if (!chapter.parentChapter) {
                response = NextResponse.json(
                    { error: 'Root chapters cannot be unarchived' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }

            if (!chapter.isArchived) {
                response = NextResponse.json({ success: true, unarchived: true });
                await session.abortTransaction();
                return;
            }

            if (chapter.parentChapter) {
                const parent = await Chapter.findById(chapter.parentChapter).session(session);
                if (parent?.isArchived) {
                    response = NextResponse.json(
                        { error: 'Parent chapter is archived' },
                        { status: 409 }
                    );
                    await session.abortTransaction();
                    return;
                }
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
            const canUnarchive =
                (chapter.branchType === 'canonical' && isStoryAuthor) ||
                (chapter.branchType === 'fanfiction' && isChapterAuthor);

            if (!canUnarchive) {
                response = NextResponse.json(
                    { error: 'Not authorized to unarchive this chapter' },
                    { status: 403 }
                );
                await session.abortTransaction();
                return;
            }

            const subtreeIds = await collectSubtreeIds(chapter._id, session);
            unarchiveStoryId = chapter.story as mongoose.Types.ObjectId;
            const countToAdd = await Chapter.countDocuments({
                _id: { $in: subtreeIds },
                branchType: { $in: ['canonical', 'fanfiction'] },
                isArchived: true,
                $or: [
                    { archivedExplicit: { $ne: true } },
                    { _id: chapter._id },
                ],
            }).session(session);

            const unarchivedAuthorDocs = await Chapter.find({
                _id: { $in: subtreeIds },
                isArchived: true,
                $or: [
                    { archivedExplicit: { $ne: true } },
                    { _id: chapter._id },
                ],
            })
                .select('author')
                .session(session)
                .lean();

            unarchivedAuthorIds = Array.from(new Set(
                unarchivedAuthorDocs
                    .map((doc: any) => doc.author?.toString())
                    .filter(Boolean)
                    .filter((id: string) => id !== user._id.toString())
            ));

            if (countToAdd > 0) {
                const StoryModel = (await import('@/lib/models/Story')).default;
                await StoryModel.findByIdAndUpdate(
                    chapter.story,
                    { $inc: { 'stats.totalChapters': countToAdd, 'stats.totalBranches': countToAdd } },
                    { session }
                );
            }

            await unarchiveSubtree(chapter._id, session);
        });

        if (response) return response;

        if (unarchivedAuthorIds.length > 0 && unarchiveStoryId) {
            try {
                const Notification = (await import('@/lib/models/Notification')).default;
                const Story = (await import('@/lib/models/Story')).default;
                const story = await Story.findById(unarchiveStoryId).select('title').lean();
                await Notification.insertMany(
                    unarchivedAuthorIds.map(authorId => ({
                        user: new mongoose.Types.ObjectId(authorId),
                        type: 'chapter_unarchived',
                        title: 'Chapter Unarchived',
                        message: `A chapter branch you contributed to in "${story?.title || 'a story'}" was unarchived and is visible again.`,
                        read: false,
                        metadata: {
                            storyId: unarchiveStoryId,
                        },
                    }))
                );
            } catch (error) {
                console.error('Failed to notify unarchived authors (non-blocking):', error);
            }
        }

        revalidateStory({ storyId: (unarchiveStoryId as mongoose.Types.ObjectId | null)?.toString() ?? null });

        return NextResponse.json({ success: true, unarchived: true });
    } catch (error: any) {
        console.error('Unarchive chapter error:', error);
        return handleApiError(error, 'Failed to unarchive chapter');
    }
}
