// File: app/api/users/[username]/followers/route.ts
// Purpose: A cursor-paged list of the user's followers, each with whether the viewer follows them.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { listFollowConnections } from '@/lib/services/UserQueryService';

export async function GET(request: NextRequest, context: { params: Promise<{ username: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:followers', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const cursor = request.nextUrl.searchParams.get('cursor');
        if (cursor && !isValidObjectId(cursor)) throw new HttpError(400, 'cursor is invalid');

        const { username } = await context.params;
        const result = await listFollowConnections(username, 'followers', cursor, await getAuthUser(request));
        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch followers');
    }
}
