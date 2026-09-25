// File: app/api/feed/route.ts
// Purpose: The For You feed — personalised for signed-in readers, the shared public ranking otherwise.
// Working: Delegates to RecommendationService; the cursor is opaque (session start + page).
// Used by: StoryList with filter="foryou" on the home page.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { getForYouPage } from '@/lib/services/RecommendationService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'feed:foryou', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        const { searchParams } = new URL(request.url);
        const requestedLimit = parseInt(searchParams.get('limit') || '10', 10);
        const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 30) : 10;

        const user = await getAuthUser(request);
        const { stories, nextCursor } = await getForYouPage(user, {
            limit,
            cursor: searchParams.get('cursor'),
        });

        return NextResponse.json(
            { stories, pagination: { limit, nextCursor } },
            {
                headers: user
                    ? { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
                    : { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60', Vary: 'Cookie' },
            }
        );
    } catch (error: any) {
        console.error('For You feed error:', error);
        return handleApiError(error, 'Failed to load your feed');
    }
}
