// File: app/api/users/[username]/route.ts
// Purpose: A public profile (by username or id) with activity and social stats, and whether the viewer follows it.
// Used by: Profile pages.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { getPublicProfile } from '@/lib/services/UserQueryService';

export async function GET(request: NextRequest, context: { params: Promise<{ username: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:profile', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const username = decodeURIComponent((await context.params).username).trim();
        const user = await getPublicProfile(username, await getAuthUser(request));
        // Private: carries the viewer's follow state, and their own email on their own profile.
        return NextResponse.json({ user }, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to get user profile');
    }
}
