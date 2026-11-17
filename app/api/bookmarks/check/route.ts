// File: app/api/bookmarks/check/route.ts
// Purpose: Whether the viewer has bookmarkd one chapter or story (id or slug). Anonymous viewers get `false`.
//
// ⚠️ WARNING: DO NOT USE THIS ENDPOINT FOR FEED RENDERING!
// It is only for single-story pages, chapter pages and hydration outside feeds.
// Feeds already carry the flags (/api/stories, /api/feed), or use
// /api/engagement/flags for a batch of ids.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { hasEngaged, parseTarget } from '@/lib/services/EngagementService';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'bookmarksheck', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await getAuthUser(request);
        if (!user) return NextResponse.json({ bookmarked: false });

        const { searchParams } = new URL(request.url);
        const target = parseTarget(searchParams.get('chapterId'), searchParams.get('storyId'));
        const bookmarked = await hasEngaged('bookmark', user, target);
        return NextResponse.json({ bookmarked }, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to check bookmark status');
    }
}
