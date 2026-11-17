// File: app/api/users/[username]/published-works/route.ts
// Purpose: Only the user's published work in other people's stories (accepted canonical chapters and fan-fiction), for viewing someone else's profile.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { listUserWorks } from '@/lib/services/UserQueryService';

export async function GET(request: NextRequest, context: { params: Promise<{ username: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:published-works', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { username } = await context.params;
        const publishedWorks = await listUserWorks(username, 'published', null);
        return NextResponse.json({ publishedWorks }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
        return handleApiError(error, 'Failed to get published works');
    }
}
