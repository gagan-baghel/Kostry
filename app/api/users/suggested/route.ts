// File: app/api/users/suggested/route.ts
// Purpose: Writers to follow, each with the reason they were suggested.
// Working: RecommendationService.suggestFollows — people followed by people you follow, writers you've read, then popular writers.
// Used by: Who to follow in the sidebar and inside the For You feed.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { unstable_cache } from 'next/cache';
import { PUBLIC_IDENTITY_TAG, suggestionsTag } from '@/lib/cache-tags';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { suggestFollows } from '@/lib/services/RecommendationService';

/** A few spare, so a card can backfill after its rows are followed. */
const SUGGESTION_COUNT = 5;

export async function GET(req: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            req,
            { key: 'users:suggested', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();
        const currentUser = await getAuthUser(req);
        const currentUserId = currentUser?._id?.toString();

        const response = await unstable_cache(async () => ({
            success: true,
            users: await suggestFollows(currentUser, SUGGESTION_COUNT),
        }), ['suggested-users-v2', currentUserId || 'anonymous'], {
            revalidate: 300,
            tags: [PUBLIC_IDENTITY_TAG, suggestionsTag(currentUserId || 'anonymous')],
        })();

        return NextResponse.json(response, {
            headers: currentUserId
                ? { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' }
                : { 'Cache-Control': 'private, no-store' },
        });
    } catch (error: unknown) {
        console.error('Error fetching suggested users:', error);
        return handleApiError(error as any, 'Failed to fetch suggested users');
    }
}
