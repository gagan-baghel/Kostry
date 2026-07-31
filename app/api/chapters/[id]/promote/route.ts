import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { getNextCanonicalBranch, promoteLineageToCanonical } from '@/lib/utils/branching';
import { handleApiError } from '@/lib/api/handle-api-error';
import { checkRateLimit } from '@/lib/rate-limit';
import { revalidateStory } from '@/lib/cache-tags';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'chapters:promote',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many promotion requests. Please slow down.' },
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
        const session = await mongoose.startSession();
        let response: NextResponse | null = null;
        let promotedStoryId: string | null = null;

        await session.withTransaction(async () => {
            const chapter = await Chapter.findById(id).session(session);
            promotedStoryId = chapter?.story ? chapter.story.toString() : null;
            if (!chapter) {
                response = NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
                await session.abortTransaction();
                return;
            }

            if (chapter.branchType !== 'fanfiction') {
                response = NextResponse.json(
                    { error: 'Only fan-fiction chapters can be promoted to canon' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }
            if (chapter.isArchived) {
                response = NextResponse.json(
                    { error: 'Archived chapters must be unarchived before promotion' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }

            if (!chapter.parentChapter) {
                response = NextResponse.json(
                    { error: 'Cannot promote a root chapter' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }

            const story = await Story.findById(chapter.story).session(session).select('author');
            if (!story) {
                response = NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
                await session.abortTransaction();
                return;
            }

            if (story.author.toString() !== user._id.toString()) {
                response = NextResponse.json(
                    { error: 'Only the story author can promote to canon' },
                    { status: 403 }
                );
                await session.abortTransaction();
                return;
            }

            const parent = await Chapter.findById(chapter.parentChapter).session(session);
            if (!parent) {
                response = NextResponse.json(
                    { error: 'Parent chapter not found' },
                    { status: 404 }
                );
                await session.abortTransaction();
                return;
            }
            if (parent.isArchived) {
                response = NextResponse.json(
                    { error: 'Parent chapter is archived' },
                    { status: 409 }
                );
                await session.abortTransaction();
                return;
            }

            // Promote lineage (includes target chapter + its parents)
            await promoteLineageToCanonical(
                chapter._id,
                new mongoose.Types.ObjectId(story.author.toString()),
                chapter.story as mongoose.Types.ObjectId,
                session
            );

            // Assign canonical numbering based on parent
            const branchInfo = await getNextCanonicalBranch(
                parent._id,
                chapter.story as mongoose.Types.ObjectId,
                session
            );

            await Chapter.findByIdAndUpdate(
                chapter.parentChapter,
                { $set: { isLocked: true } },
                { session }
            );

            await Chapter.findByIdAndUpdate(
                chapter._id,
                {
                    $set: {
                        branchType: 'canonical',
                        branchOwner: story.author,
                        chapterNumber: branchInfo.chapterNumber,
                        baseChapterNumber: branchInfo.baseChapterNumber,
                        branchId: branchInfo.branchId,
                    }
                },
                { session }
            );
        });

        if (response) return response;

        revalidateStory({ storyId: promotedStoryId });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Promote to canon error:', error);
        return handleApiError(error, 'Failed to promote chapter');
    }
}
