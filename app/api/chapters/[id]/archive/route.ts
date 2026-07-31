import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import MergeRequest from '@/lib/models/MergeRequest';
import { getAuthUser } from '@/lib/middleware/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { revalidateStory } from '@/lib/cache-tags';
import { archiveSubtree, collectSubtreeIds } from '@/lib/utils/archive';
import { getNextFanfictionBranch } from '@/lib/utils/branching';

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
            key: 'chapters:archive',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many archive requests. Please slow down.' },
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
        let archivedAuthorIds: string[] = [];
        let archiveStoryId: mongoose.Types.ObjectId | null = null;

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
                    { error: 'Pending chapters cannot be archived directly' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }
            if (!chapter.parentChapter) {
                response = NextResponse.json(
                    { error: 'Root chapters cannot be archived' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
            }

            if (chapter.isArchived) {
                response = NextResponse.json({ success: true, archived: true });
                await session.abortTransaction();
                return;
            }

            const Story = (await import('@/lib/models/Story')).default;
            const story = await Story.findById(chapter.story).select('author slug').session(session).lean();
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
            const canArchive =
                (chapter.branchType === 'canonical' && isStoryAuthor) ||
                (chapter.branchType === 'fanfiction' && isChapterAuthor);

            if (!canArchive) {
                response = NextResponse.json(
                    { error: 'Not authorized to archive this chapter' },
                    { status: 403 }
                );
                await session.abortTransaction();
                return;
            }

            const subtreeIds = await collectSubtreeIds(chapter._id, session);
            archiveStoryId = chapter.story as mongoose.Types.ObjectId;

            const StoryModel = (await import('@/lib/models/Story')).default;
            const countToRemove = await Chapter.countDocuments({
                _id: { $in: subtreeIds },
                branchType: { $in: ['canonical', 'fanfiction'] },
                isArchived: { $ne: true },
            }).session(session);

            // Auto-reject any pending chapters under this subtree
            const pendingChapters = await Chapter.find({
                _id: { $in: subtreeIds },
                branchType: 'pending',
            }).session(session);

            const { slugify } = await import('@/lib/utils/slugify');
            for (const pendingChapter of pendingChapters) {
                if (!pendingChapter.parentChapter) continue;

                const branchInfo = await getNextFanfictionBranch(
                    pendingChapter.parentChapter as mongoose.Types.ObjectId,
                    chapter.story as mongoose.Types.ObjectId,
                    session
                );

                const baseSlug = `${story.slug || 'story'}-${slugify(pendingChapter.title)}`;
                const newSlug = await buildUniqueSlug({
                    storyId: chapter.story.toString(),
                    baseSlug,
                    session,
                });

                pendingChapter.chapterNumber = branchInfo.chapterNumber;
                pendingChapter.baseChapterNumber = branchInfo.baseChapterNumber;
                pendingChapter.branchId = branchInfo.branchId;
                pendingChapter.branchType = 'fanfiction';
                pendingChapter.branchOwner = pendingChapter.author;
                pendingChapter.slug = newSlug;
                await pendingChapter.save({ session });

                await MergeRequest.findOneAndUpdate(
                    { chapter: pendingChapter._id, status: 'pending' },
                    { status: 'rejected', reviewNotes: 'Parent chapter archived', decidedAt: new Date() },
                    { session }
                );

                pendingNotifications.push({
                    submitter: pendingChapter.author as mongoose.Types.ObjectId,
                    chapterTitle: pendingChapter.title,
                    storyId: chapter.story as mongoose.Types.ObjectId,
                });
            }

            if (countToRemove > 0) {
                await StoryModel.findByIdAndUpdate(
                    chapter.story,
                    { $inc: { 'stats.totalChapters': -countToRemove, 'stats.totalBranches': -countToRemove } },
                    { session }
                );
            }

            const authorDocs = await Chapter.find({ _id: { $in: subtreeIds } })
                .select('author')
                .session(session)
                .lean();
            archivedAuthorIds = Array.from(new Set(
                authorDocs
                    .map((doc: any) => doc.author?.toString())
                    .filter(Boolean)
                    .filter((id: string) => id !== user._id.toString())
            ));

            await archiveSubtree(chapter._id, user._id, session);
        });

        if (response) return response;

        // Non-blocking notifications for auto-rejected pending submissions
        if (pendingNotifications.length > 0) {
            try {
                const Notification = (await import('@/lib/models/Notification')).default;
                const Story = (await import('@/lib/models/Story')).default;
                const storyIds = Array.from(new Set(pendingNotifications.map(n => n.storyId.toString())));
                const stories = await Story.find({ _id: { $in: storyIds } }).select('title').lean();
                const storyMap = new Map(stories.map((s: any) => [s._id.toString(), s.title]));

                await Notification.insertMany(
                    pendingNotifications.map(n => ({
                        user: n.submitter,
                        type: 'merge_request_rejected',
                        title: '❌ Your Merge Request Was Rejected',
                        message: `Your chapter "${n.chapterTitle}" was not accepted because its parent was archived. It is now published as archived fan-fiction.`,
                        read: false,
                        metadata: {
                            storyId: n.storyId,
                            storyTitle: storyMap.get(n.storyId.toString()),
                        },
                    }))
                );
            } catch (error) {
                console.error('Failed to create archive rejection notifications (non-blocking):', error);
            }
        }

        if (archivedAuthorIds.length > 0 && archiveStoryId) {
            try {
                const Notification = (await import('@/lib/models/Notification')).default;
                const Story = (await import('@/lib/models/Story')).default;
                const story = await Story.findById(archiveStoryId).select('title').lean();
                await Notification.insertMany(
                    archivedAuthorIds.map(authorId => ({
                        user: new mongoose.Types.ObjectId(authorId),
                        type: 'merge_request_rejected',
                        title: 'Chapter Archived',
                        message: `A chapter branch you contributed to in "${story?.title || 'a story'}" was archived.`,
                        read: false,
                        metadata: {
                            storyId: archiveStoryId,
                        },
                    }))
                );
            } catch (error) {
                console.error('Failed to notify archived authors (non-blocking):', error);
            }
        }

        // Archiving hides a whole subtree from public reads; purge before
        // responding so the story page and branch map stop listing it.
        revalidateStory({ storyId: (archiveStoryId as mongoose.Types.ObjectId | null)?.toString() ?? null });

        return NextResponse.json({ success: true, archived: true });
    } catch (error: any) {
        console.error('Archive chapter error:', error);
        return handleApiError(error, 'Failed to archive chapter');
    }
}
