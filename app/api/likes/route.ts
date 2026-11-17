// File: app/api/likes/route.ts
// Purpose: POST sets a like to the requested state (`liked`), or toggles it when omitted; DELETE removes it. Notifies the author on a new like.
// Used by: Like buttons on story and chapter cards and pages.

import { NextRequest, NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/middleware/auth';
import { EngagementService, notifyLike } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { HttpError } from '@/lib/api/transaction';
import { rateLimitGuard } from '@/lib/rate-limit';
import { isValidObjectId } from '@/lib/api/validation';
import { readJsonObject } from '@/lib/api/read-json';
import { log } from '@/lib/log';

async function updateLike(request: NextRequest, remove = false) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'likes:toggle', limit: 60, windowMs: 60_000 },
            'Too many like requests. Please slow down.',
        );
        if (limited) return limited;

        const user = await requireAuthUser(request);
        const body: Record<string, unknown> = remove
            ? Object.fromEntries(request.nextUrl.searchParams)
            : await readJsonObject(request);
        const { chapterId, storyId } = body;
        const targetId = chapterId || storyId;
        if (!!chapterId === !!storyId || typeof targetId !== 'string' || !isValidObjectId(targetId)) {
            throw new HttpError(400, 'Provide exactly one valid chapter ID or story ID');
        }
        if (body.liked !== undefined && typeof body.liked !== 'boolean') {
            throw new HttpError(400, 'liked must be a boolean');
        }

        const target = { targetType: chapterId ? ('chapter' as const) : ('story' as const), targetId };
        const liked = await EngagementService.setLike(
            String(user._id),
            target.targetType,
            targetId,
            remove ? false : (body.liked as boolean | undefined),
        );
        if (liked) {
            // Best-effort: a failed lookup must not turn a saved like into a 500.
            await notifyLike(user, target).catch((error) => log.warn('likes.notify_failed', { error }));
        }
        return NextResponse.json({ liked, message: liked ? 'Like saved successfully' : 'Like removed successfully' });
    } catch (error) {
        return handleApiError(error, 'Failed to update like');
    }
}

export async function POST(request: NextRequest) {
    return updateLike(request);
}

export async function DELETE(request: NextRequest) {
    return updateLike(request, true);
}
