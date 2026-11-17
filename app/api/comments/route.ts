// File: app/api/comments/route.ts
// Purpose: GET lists comments for a target, POST creates one, DELETE removes one with its replies.
// Used by: Comment sections on stories and chapters.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser, requireAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { clampInt } from '@/lib/api/paginate';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId, validateStringField } from '@/lib/api/validation';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { createComment, deleteCommentThread, listComments, parseCommentTarget } from '@/lib/services/CommentService';

const COMMENT_MAX_LENGTH = 2000;

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:read', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { searchParams } = new URL(request.url);
        const target = parseCommentTarget(
            searchParams.get('targetType'),
            searchParams.get('targetId'),
            searchParams.get('parentComment'),
        );
        const result = await listComments(
            target,
            {
                limit: clampInt(searchParams.get('limit'), 1, 100, 50),
                cursor: searchParams.get('cursor'),
            },
            await getAuthUser(request),
        );
        return NextResponse.json(result);
    } catch (error) {
        return handleApiError(error, 'Failed to get comments');
    }
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:create', limit: 30, windowMs: 60_000 },
            'Too many comments. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const body = await readJsonObject(request);
        const target = parseCommentTarget(body.targetType, body.targetId, body.parentComment);
        const content = validateStringField(
            typeof body.content === 'string' ? normalizeUnicode(body.content) : body.content,
            { field: 'Content', max: COMMENT_MAX_LENGTH },
        );
        if (!content.ok) throw new HttpError(400, content.error);

        const comment = await createComment(target, content.value, user);
        return NextResponse.json({ comment }, { status: 201 });
    } catch (error) {
        return handleApiError(error, 'Failed to create comment');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:delete', limit: 30, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const id = new URL(request.url).searchParams.get('id');
        if (!id || !isValidObjectId(id)) throw new HttpError(400, 'Comment id is invalid');

        const deleted = await deleteCommentThread(id, user);
        return NextResponse.json({ message: 'Comment deleted', deleted });
    } catch (error) {
        return handleApiError(error, 'Failed to delete comment');
    }
}
