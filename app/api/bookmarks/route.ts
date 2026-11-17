// File: app/api/bookmarks/route.ts
// Purpose: POST sets a bookmark to the requested state (`bookmarked`), or toggles it when that is omitted; DELETE removes one; GET lists the viewer's bookmarks.
// Used by: Bookmark buttons and the bookmarks page.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { clampInt } from '@/lib/api/paginate';
import { HttpError } from '@/lib/api/transaction';
import { rateLimitGuard } from '@/lib/rate-limit';
import { parseTarget } from '@/lib/services/EngagementService';
import { listBookmarks, removeBookmark, setBookmark } from '@/lib/services/BookmarkService';

const TOGGLE_LIMIT = { key: 'bookmarks:toggle', limit: 60, windowMs: 60_000 };
const TOGGLE_LIMIT_MESSAGE = 'Too many bookmark requests. Please slow down.';

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(request, TOGGLE_LIMIT, TOGGLE_LIMIT_MESSAGE);
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const body = await readJsonObject(request);
        if (body.bookmarked !== undefined && typeof body.bookmarked !== 'boolean') {
            throw new HttpError(400, 'bookmarked must be a boolean');
        }
        const target = parseTarget(body.chapterId, body.storyId);

        const bookmarked = await setBookmark(user, target, body.bookmarked);
        return NextResponse.json({
            message: bookmarked
                ? `${target.targetType === 'chapter' ? 'Chapter' : 'Story'} bookmarked successfully`
                : 'Bookmark removed successfully',
            bookmarked,
        });
    } catch (error) {
        return handleApiError(error, 'Failed to bookmark content');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(request, TOGGLE_LIMIT, TOGGLE_LIMIT_MESSAGE);
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const { searchParams } = new URL(request.url);
        await removeBookmark(user, parseTarget(searchParams.get('chapterId'), searchParams.get('storyId')));
        return NextResponse.json({ message: 'Bookmark removed successfully' });
    } catch (error) {
        return handleApiError(error, 'Failed to remove bookmark');
    }
}

export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const user = await requireAuthUser(request);
        const { searchParams } = new URL(request.url);

        const typeParam = searchParams.get('type')?.trim().toLowerCase() || null;
        const type = typeParam === 'story' || typeParam === 'chapter' ? typeParam : null;
        if (typeParam && !type) throw new HttpError(400, 'type must be "story" or "chapter"');

        const result = await listBookmarks(user, {
            type,
            limit: clampInt(searchParams.get('limit'), 1, 50, 20),
            cursor: searchParams.get('cursor'),
        });
        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to get bookmarks');
    }
}
