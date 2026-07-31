// File: app/api/stories/[id]/route.ts
// Purpose: Retrieves a specific story and its first chapter.
// Working: Finds the story by ID or slug, populates author info, fetches the first chapter, and returns both.
// Used by: Frontend story detail page to display story metadata and initial chapter.

import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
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
import { checkRateLimit } from '@/lib/rate-limit';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';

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

        // Get first chapter
        let firstChapter = await Chapter.findOne({
            story: story._id,
            branchId: '1',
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

        const headers = user
            ? {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                'Vary': 'Cookie',
            };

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
        const rate = await checkRateLimit(request, {
            key: 'stories:update',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many story updates. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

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

        const body = await request.json();
        const { title, description, genre, coverImage, status } = body;

        // Update story
        if (title) story.title = title;
        if (description) story.description = description;
        if (genre) story.genre = genre;
        if (coverImage !== undefined) story.coverImage = coverImage;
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
        const rate = await checkRateLimit(request, {
            key: 'stories:delete',
            limit: 10,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many delete requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const params = await context.params;
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const session = await mongoose.startSession();
        let response: NextResponse | null = null;

        try {
            await session.withTransaction(async () => {
                const story = await Story.findById(params.id).session(session);

                if (!story) {
                    response = NextResponse.json(
                        { error: 'Story not found' },
                        { status: 404 }
                    );
                    return;
                }

                if (story.author.toString() !== user._id.toString()) {
                    response = NextResponse.json(
                        { error: 'Only the author can delete this story' },
                        { status: 403 }
                    );
                    return;
                }

                const chapterCount = await Chapter.countDocuments({ story: story._id }).session(session);

                if (chapterCount > 1) {
                    story.status = 'archived';
                    await story.save({ session });
                    response = NextResponse.json({
                        message: 'Story archived (cannot delete stories with branches)',
                        story,
                    });
                    return;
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

                response = NextResponse.json({
                    message: 'Story deleted successfully',
                });
            });
        } finally {
            await session.endSession();
        }

        // Deletion and archival both remove the story from every public
        // surface — story page, branch map, genre hub, sitemap and feed.
        revalidateStory({ storyId: String(params.id) });

        if (response) {
            return response;
        }
        return NextResponse.json(
            { error: 'Failed to delete story' },
            { status: 500 }
        );
    } catch (error: any) {
        console.error('Delete story error:', error);
        return handleApiError(error, 'Failed to delete story');
    }
}
