// File: app/api/comments/route.ts
// Purpose: Provides GET to fetch comments for a target and POST to create a new comment.
// Working: Retrieves query parameters, validates, fetches comments with author info, or creates a comment after auth.
// Used by: Frontend comment sections on stories and chapters.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Comment from '@/lib/models/Comment';
import CommentVote from '@/lib/models/CommentVote';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { checkRateLimit } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { isValidObjectId, validateStringField } from '@/lib/api/validation';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';

async function ensureCommentThreadVisible(commentId: string, viewerId?: string | null) {
    let cursorId: string | null = commentId;
    for (let depth = 0; depth < 10 && cursorId; depth += 1) {
        const targetComment: any = await Comment.findById(cursorId).select('targetType targetId').lean();
        if (!targetComment) {
            return false;
        }
        if (targetComment.targetType === 'story') {
            return !!(await EngagementService.ensureStoryExists(targetComment.targetId.toString(), viewerId));
        }
        if (targetComment.targetType === 'chapter') {
            return !!(await EngagementService.ensureChapterExists(targetComment.targetId.toString(), viewerId));
        }
        if (targetComment.targetType !== 'comment') {
            return false;
        }
        cursorId = targetComment.targetId?.toString() || null;
    }
    return false;
}

// Get comments for a target
export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const { searchParams } = new URL(request.url);
        const targetType = searchParams.get('targetType');
        const targetId = searchParams.get('targetId');
        const parentComment = searchParams.get('parentComment');
        const cursor = searchParams.get('cursor');
        const requestedLimit = parseInt(searchParams.get('limit') || '50', 10);
        const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50;
        const currentUser = await getAuthUser(request);

        if (!targetType || !targetId) {
            return NextResponse.json(
                { error: 'targetType and targetId are required' },
                { status: 400 }
            );
        }

        if (!['story', 'chapter', 'comment'].includes(targetType)) {
            return NextResponse.json({ error: 'targetType is invalid' }, { status: 400 });
        }
        if (!isValidObjectId(targetId)) {
            return NextResponse.json({ error: 'targetId is invalid' }, { status: 400 });
        }
        if (parentComment && !isValidObjectId(parentComment)) {
            return NextResponse.json({ error: 'parentComment is invalid' }, { status: 400 });
        }
        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, currentUser?._id?.toString());
            if (!chapter) {
                return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
            }
        }
        if (targetType === 'story') {
            const story = await EngagementService.ensureStoryExists(targetId, currentUser?._id?.toString());
            if (!story) {
                return NextResponse.json({ error: 'Story not found' }, { status: 404 });
            }
        }
        if (targetType === 'comment') {
            const isVisible = await ensureCommentThreadVisible(targetId, currentUser?._id?.toString());
            if (!isVisible) {
                return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
            }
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

        const parseCursor = (raw: string | null) => {
            if (!raw) return null;
            try {
                const decoded = Buffer.from(raw, 'base64url').toString('utf8');
                return JSON.parse(decoded) as { createdAt: string; _id: string };
            } catch {
                return null;
            }
        };

        const cursorData = parseCursor(cursor);
        if (cursorData) {
            query.$or = [
                { createdAt: { $lt: new Date(cursorData.createdAt) } },
                { createdAt: new Date(cursorData.createdAt), _id: { $lt: cursorData._id } },
            ];
        }

        const comments = await Comment.find(query)
            .populate('author', 'username displayName avatar clerkUserId moderation role visibility')
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();

        let voteMap = new Map<string, number>();
        if (currentUser && comments.length > 0) {
            const voteDocs = await CommentVote.find({
                user: currentUser._id,
                comment: { $in: comments.map((comment) => comment._id) },
            }).select('comment value').lean();
            voteMap = new Map(voteDocs.map((vote) => [vote.comment.toString(), vote.value]));
        }

        const commentsWithVotes = comments.map((comment: any) => ({
            ...comment,
            author: sanitizePublicAuthor(comment.author),
            userVote: voteMap.get(comment._id.toString()) || 0,
        }));

        const nextCursor = comments.length > 0
            ? Buffer.from(JSON.stringify({
                createdAt: comments[comments.length - 1].createdAt.toISOString(),
                _id: comments[comments.length - 1]._id.toString()
            })).toString('base64url')
            : null;

        return NextResponse.json({ comments: commentsWithVotes, pagination: { limit, nextCursor } });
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
        const rate = await checkRateLimit(request, {
            key: 'comments:create',
            limit: 30,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many comments. Please slow down.' },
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

        const body = await request.json();
        const { targetType, targetId, content, parentComment } = body;
        const normalizedContent = typeof content === 'string' ? normalizeUnicode(content) : content;

        if (!targetType || !targetId) {
            return NextResponse.json(
                { error: 'targetType and targetId are required' },
                { status: 400 }
            );
        }
        if (!['story', 'chapter', 'comment'].includes(targetType)) {
            return NextResponse.json({ error: 'targetType is invalid' }, { status: 400 });
        }
        if (!isValidObjectId(targetId)) {
            return NextResponse.json({ error: 'targetId is invalid' }, { status: 400 });
        }
        if (parentComment && !isValidObjectId(parentComment)) {
            return NextResponse.json({ error: 'parentComment is invalid' }, { status: 400 });
        }
        if (targetType === 'story') {
            const story = await EngagementService.ensureStoryExists(targetId, user._id.toString());
            if (!story) {
                return NextResponse.json({ error: 'Story not found' }, { status: 404 });
            }
        }
        if (targetType === 'comment') {
            const isVisible = await ensureCommentThreadVisible(targetId, user._id.toString());
            if (!isVisible) {
                return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
            }
        }
        if (targetType === 'chapter') {
            const chapter = await EngagementService.ensureChapterExists(targetId, user._id.toString());
            if (!chapter) {
                return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
            }
        }
        if (parentComment) {
            const parent = await Comment.findById(parentComment).select('targetType targetId').lean();
            if (!parent) {
                return NextResponse.json({ error: 'parentComment not found' }, { status: 404 });
            }
            if (
                parent.targetType !== targetType ||
                parent.targetId.toString() !== targetId.toString()
            ) {
                return NextResponse.json(
                    { error: 'parentComment does not belong to the specified target' },
                    { status: 400 }
                );
            }
        }

        const contentCheck = validateStringField(normalizedContent, { field: 'Content', max: 2000 });
        if (!contentCheck.ok) {
            return NextResponse.json({ error: contentCheck.error }, { status: 400 });
        }

        const comment = await Comment.create({
            targetType,
            targetId,
            author: user._id,
            content: contentCheck.value,
            parentComment: parentComment || undefined,
        });

        if (targetType === 'chapter') {
            await EngagementService.incrementChapterComments(targetId, 1);
        }

        const populatedComment = await Comment.findById(comment._id)
            .populate('author', 'username displayName avatar clerkUserId moderation role visibility');

        return NextResponse.json(
            {
                comment: populatedComment
                    ? {
                        ...populatedComment.toObject(),
                        author: sanitizePublicAuthor((populatedComment as any).author),
                    }
                    : null,
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('Create comment error:', error);
        return handleApiError(error, 'Failed to create comment');
    }
}
