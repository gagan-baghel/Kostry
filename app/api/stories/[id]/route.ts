// File: app/api/stories/[id]/route.ts
// Purpose: Retrieves a specific story and its first chapter.
// Working: Finds the story by ID or slug, populates author info, fetches the first chapter, and returns both.
// Used by: Frontend story detail page to display story metadata and initial chapter.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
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
                .populate('author', 'username displayName avatar')
                .lean();
        }

        // If not found by ID (or not a valid ID), try finding by slug
        if (!story) {
            story = await Story.findOne({ slug: id })
                .select('title slug description genre tags stats createdAt author status')
                .populate('author', 'username displayName avatar')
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
            .populate('author', 'username displayName avatar')
            .lean();

        return NextResponse.json({ story: updatedStory });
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
                { error: 'Only the author can archive this story' },
                { status: 403 }
            );
        }

        // Check if story has branches
        const chapterCount = await Chapter.countDocuments({ story: params.id });

        if (chapterCount > 1) {
            // Archive instead of delete
            story.status = 'archived';
            await story.save();

            return NextResponse.json({
                message: 'Story archived (cannot delete stories with branches)',
                story,
            });
        }

        // Can delete if only has Chapter 1
        const chapterDocs = await Chapter.find({ story: params.id }).select('_id').lean();
        const chapterIds = chapterDocs.map(chapter => chapter._id);

        const commentDocs = await Comment.find({
            $or: [
                { targetType: 'story', targetId: story._id },
                { targetType: 'chapter', targetId: { $in: chapterIds } },
            ]
        }).select('_id').lean();
        const commentIds = commentDocs.map(comment => comment._id);

        await Story.findByIdAndDelete(params.id);
        await Chapter.deleteMany({ story: params.id });
        await MergeRequest.deleteMany({ story: params.id });
        await Like.deleteMany({
            $or: [
                { targetType: { $in: ['Story', 'story'] }, target: story._id },
                { targetType: { $in: ['Chapter', 'chapter'] }, target: { $in: chapterIds } },
                { chapter: { $in: chapterIds } },
            ]
        });
        await Bookmark.deleteMany({
            $or: [
                { targetType: { $in: ['Story', 'story'] }, target: story._id },
                { targetType: { $in: ['Chapter', 'chapter'] }, target: { $in: chapterIds } },
            ]
        });
        await Comment.deleteMany({
            $or: [
                { targetType: 'story', targetId: story._id },
                { targetType: 'chapter', targetId: { $in: chapterIds } },
            ]
        });
        if (commentIds.length > 0) {
            await CommentVote.deleteMany({ comment: { $in: commentIds } });
        }

        return NextResponse.json({
            message: 'Story deleted successfully',
        });
    } catch (error: any) {
        console.error('Delete story error:', error);
        return handleApiError(error, 'Failed to delete story');
    }
}
