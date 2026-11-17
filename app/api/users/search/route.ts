// File: app/api/users/search/route.ts
// Purpose: Type-ahead search over public usernames and display names.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { clampInt } from '@/lib/api/paginate';
import { rateLimitGuard } from '@/lib/rate-limit';
import { searchUsers } from '@/lib/services/UserQueryService';

export async function GET(request: NextRequest) {
    try {
        // Unauthenticated and a collection scan (leading-wildcard regex): without
        // a limit it is a cheap DoS and an enumeration oracle. 30/min still
        // covers type-ahead.
        const limited = await rateLimitGuard(
            request,
            { key: 'users:search', limit: 30, windowMs: 60_000 },
            'Too many searches. Please slow down.',
        );
        if (limited) return limited;

        const { searchParams } = new URL(request.url);
        const q = (searchParams.get('q') || '').trim();
        if (!q) return NextResponse.json({ users: [] }, { headers: { 'Cache-Control': 'no-store' } });

        await connectDB();
        const users = await searchUsers(q, clampInt(searchParams.get('limit'), 1, 20, 10), await getAuthUser(request));
        return NextResponse.json({ users }, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to search users');
    }
}
