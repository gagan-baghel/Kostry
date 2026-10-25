import { readJsonObject } from '@/lib/api/read-json';
// File: app/api/stories/[id]/route.ts
// Purpose: GET returns a story (by id or slug) and its first chapter; PUT edits its details or status; DELETE deletes it, or archives it once it has more than one chapter.
// Working: Drafts and archived stories are visible to their author only; PUT and DELETE are author-only.
// Used by: The contribute page (GET), the story owner menu (PUT/DELETE) and Restore on the author's profile (PUT). The public story page reads StoryQueryService directly.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { revalidateStory } from '@/lib/cache-tags';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Like from '@/lib/models/Like';
import Bookmark from '@/lib/models/Bookmark';
import MergeRequest from '@/lib/models/MergeRequest';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { storyUpdateSchema } from '@/lib/api/schemas';
import { normalizeUnicode } from '@/lib/utils/unicode';

const PUBLIC_STORY_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();

        const params = await context.params;
        const mongoose = await import('mongoose');

        const id = params.id;

        const user = await getAuthUser(request);
        let story = null;

        // Try finding by ID first if it looks like an ObjectId
        if (mongoose.isValidObjectId(id)) {
            story = await Story.findById(id)
                .select('title slug description genre tags stats createdAt author status')
                .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
                .lean();
        }

        // If not found by ID (or not a valid ID), try finding by slug
        if (!story) {
            story = await Story.findOne({ slug: id })
                .select('title slug description genre tags stats createdAt author status')
                .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
                .lean();
        }

        if (!story) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

        if (story.status !== 'published') {
            const isAuthor = user && story.author && story.author._id?.toString() === user._id.toString();
            if (!isAuthor) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        story = {
            ...story,
            author: sanitizePublicAuthor(story.author),
        };

        // Get first chapter: the root, which the unique index guarantees is one.
        let firstChapter = await Chapter.findOne({
            story: story._id,
            parentChapter: null,
        })
            .select('title slug chapterNumber branchType createdAt author isArchived')
            .lean();
        if (firstChapter?.isArchived) {
            const isStoryAuthor = user && story.author && story.author._id?.toString() === user._id.toString();
            const isChapterAuthor = user && firstChapter.author?.toString() === user._id.toString();
            if (!isStoryAuthor && !isChapterAuthor) {
                firstChapter = null;
            }
        }

        const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

        return NextResponse.json({
            story,
            firstChapter,
        }, { headers });
    } catch (error: any) {
        console.error('Get story error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch story' },
            { status: 500 }
        );
    }
}

export async function PUT(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:update', limit: 20, windowMs: 60_000 },
            'Too many story updates. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const params = await context.params;
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const story = await Story.findById(params.id);

        if (!story) {
            return NextResponse.json(
                { error: 'Story not found' },
                { status: 404 }
            );
        }

        // Check if user is the author
        if (story.author.toString() !== user._id.toString()) {
            return NextResponse.json(
                { error: 'Only the author can update this story' },
                { status: 403 }
            );
        }

        const body = await readJsonObject(request);
        const validation = storyUpdateSchema.safeParse({
            ...body,
            title: typeof body?.title === 'string' ? normalizeUnicode(body.title) : body?.title,
            description: typeof body?.description === 'string' ? normalizeUnicode(body.description) : body?.description,
        });
        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0]?.message || 'Invalid request body' },
                { status: 400 }
            );
        }
        const { title, description, genre, coverImage, tags, status } = validation.data;

        // The slug is deliberately not re-derived from a new title: it is the
        // story's public URL, and changing it would break every shared link.
        if (title) story.title = title;
        if (description) story.description = description;
        if (genre) story.genre = genre;
        if (tags) story.tags = tags;
        if (coverImage !== undefined) story.coverImage = coverImage || undefined;
        if (status) story.status = status;

        await story.save();

        const updatedStory = await Story.findById(story._id)
            .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
            .lean();

        revalidateStory({ storyId: story._id.toString(), storySlug: (updatedStory as any)?.slug });

        return NextResponse.json({
            story: updatedStory
                ? {
                    ...updatedStory,
                    author: sanitizePublicAuthor((updatedStory as any).author),
                }
                : null,
        });
    } catch (error: any) {
        console.error('Update story error:', error);
        return handleApiError(error, 'Failed to update story');
    }
}

export async function DELETE(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:delete', limit: 10, windowMs: 60_000 },
            'Too many delete requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const params = await context.params;
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const outcome = await runInTransaction(async (session) => {
            const story = await Story.findById(params.id).session(session);

            if (!story) {
                throw new HttpError(404, 'Story not found');
            }

            if (story.author.toString() !== user._id.toString()) {
                throw new HttpError(403, 'Only the author can delete this story');
            }

            const chapterCount = await Chapter.countDocuments({ story: story._id }).session(session);

            // A story that has grown branches belongs to its contributors too,
            // so it is retired rather than destroyed.
            if (chapterCount > 1) {
                story.status = 'archived';
                await story.save({ session });
                return {
                    slug: story.slug,
                    archived: true as const,
                    body: {
                        message: 'Story archived (cannot delete stories with branches)',
                        story,
                    },
                };
            }

            const chapterDocs = await Chapter.find({ story: story._id }).select('_id').session(session).lean();
            const chapterIds = chapterDocs.map(chapter => chapter._id);

            const commentFilter: any = {
                $or: [
                    { targetType: 'story', targetId: story._id },
                    { targetType: 'chapter', targetId: { $in: chapterIds } },
                ]
            };
            const commentDocs = await Comment.find(commentFilter).select('_id').session(session).lean();
            const commentIds = commentDocs.map(comment => comment._id);

            if (commentIds.length > 0) {
                await CommentVote.deleteMany({ comment: { $in: commentIds } }).session(session);
            }
            await Comment.deleteMany(commentFilter).session(session);
            await Like.deleteMany({
                $or: [
                    { targetType: 'story', target: story._id },
                    { targetType: 'chapter', target: { $in: chapterIds } },
                ],
            }).session(session);
            await Bookmark.deleteMany({
                $or: [
                    { targetType: 'story', target: story._id },
                    { targetType: 'chapter', target: { $in: chapterIds } },
                ],
            }).session(session);
            await MergeRequest.deleteMany({ story: story._id }).session(session);
            await Chapter.deleteMany({ story: story._id }).session(session);
            await Story.deleteOne({ _id: story._id }).session(session);

            return {
                slug: story.slug,
                archived: false as const,
                body: { message: 'Story deleted successfully' },
            };
        });

        // Deletion and archival both remove the story from every public
        // surface — story page, branch map, genre hub, sitemap and feed.
        // Only reached on success now: a 404 or 403 no longer purges caches
        // for a story the caller was not allowed to touch.
        revalidateStory({ storyId: String(params.id), storySlug: outcome.slug });

        return NextResponse.json(outcome.body);
    } catch (error: any) {
        console.error('Delete story error:', error);
        return handleApiError(error, 'Failed to delete story');
    }
}
