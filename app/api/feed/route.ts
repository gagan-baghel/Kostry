// File: app/api/feed/route.ts
// Purpose: The For You feed — personalised for signed-in readers, the shared public ranking otherwise.
// Working: Delegates to RecommendationService; the cursor is opaque (session start + page).
// Used by: StoryList with filter="foryou" on the home page.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { getForYouPage } from '@/lib/services/RecommendationService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { clampInt } from '@/lib/api/paginate';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'feed:foryou', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        const { searchParams } = new URL(request.url);
        const limit = clampInt(searchParams.get('limit'), 1, 30, 10);

        const user = await getAuthUser(request);
        const { stories, nextCursor } = await getForYouPage(user, {
            limit,
            cursor: searchParams.get('cursor'),
        });

        return NextResponse.json(
            { stories, pagination: { limit, nextCursor } },
            {
                headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
            },
        );
    } catch (error) {
        return handleApiError(error, 'Failed to load your feed');
    }
}
