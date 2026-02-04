// File: app/api/comments/route.ts
// Purpose: Provides GET to fetch comments for a target and POST to create a new comment.
// Working: Retrieves query parameters, validates, fetches comments with author info, or creates a comment after auth.
// Used by: Frontend comment sections on stories and chapters.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Comment from '@/lib/models/Comment';
import { getAuthUser } from '@/lib/middleware/auth';

// Get comments for a target
export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const { searchParams } = new URL(request.url);
        const targetType = searchParams.get('targetType');
        const targetId = searchParams.get('targetId');
        const parentComment = searchParams.get('parentComment');

        if (!targetType || !targetId) {
            return NextResponse.json(
                { error: 'targetType and targetId are required' },
                { status: 400 }
            );
        }

        const query: any = {
            targetType,
            targetId,
        };

        // If parentComment is provided, get only direct replies to that comment
        // Otherwise, get ALL comments for this target (for building the tree)
        if (parentComment) {
            query.parentComment = parentComment;
        }
        // Note: We removed the "else" clause that filtered out nested comments
        // This allows the frontend to build the complete comment tree

        const comments = await Comment.find(query)
            .populate('author', 'username displayName avatar')
            .sort({ createdAt: -1 })
            .limit(100);

        return NextResponse.json({ comments });
    } catch (error: any) {
        console.error('Get comments error:', error);
        return NextResponse.json(
            { error: 'Failed to get comments' },
            { status: 500 }
        );
    }
}

// Create a comment
export async function POST(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { targetType, targetId, content, parentComment } = body;

        if (!targetType || !targetId || !content) {
            return NextResponse.json(
                { error: 'targetType, targetId, and content are required' },
                { status: 400 }
            );
        }

        if (content.length > 2000) {
            return NextResponse.json(
                { error: 'Comment too long (max 2000 characters)' },
                { status: 400 }
            );
        }

        const comment = await Comment.create({
            targetType,
            targetId,
            author: user._id,
            content,
            parentComment: parentComment || undefined,
        });

        if (targetType === 'chapter') {
            const Chapter = (await import('@/lib/models/Chapter')).default;
            await Chapter.findByIdAndUpdate(targetId, {
                $inc: { 'stats.comments': 1 },
            });
        }

        const populatedComment = await Comment.findById(comment._id)
            .populate('author', 'username displayName avatar');

        return NextResponse.json(
            { comment: populatedComment },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('Create comment error:', error);
        return NextResponse.json(
            { error: 'Failed to create comment' },
            { status: 500 }
        );
    }
}
