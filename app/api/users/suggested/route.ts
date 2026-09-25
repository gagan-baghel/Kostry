// File: app/api/users/suggested/route.ts
// Purpose: Writers to follow, each with the reason they were suggested.
// Working: RecommendationService.suggestFollows — people followed by people you follow, writers you've read, then popular writers.
// Used by: Who to follow in the sidebar and inside the For You feed.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { suggestedUsersCache, CacheKeys } from '@/lib/cache';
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

        // PERFORMANCE: per-user cache (5 minute TTL), cleared on follow and mute.
        if (currentUserId) {
            const cached = await suggestedUsersCache.get(CacheKeys.suggestedUsers(currentUserId));
            if (cached) {
                return NextResponse.json(cached, {
                    headers: { 'X-Cache': 'HIT', 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' },
                });
            }
        }

        const response = {
            success: true,
            users: await suggestFollows(currentUser, SUGGESTION_COUNT),
        };

        if (currentUserId) {
            await suggestedUsersCache.set(CacheKeys.suggestedUsers(currentUserId), response, 300000);
        }

        return NextResponse.json(response, {
            headers: currentUserId
                ? { 'X-Cache': 'MISS', 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' }
                : { 'X-Cache': 'MISS', 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
        });
    } catch (error: unknown) {
        console.error('Error fetching suggested users:', error);
        return handleApiError(error as any, 'Failed to fetch suggested users');
    }
}
