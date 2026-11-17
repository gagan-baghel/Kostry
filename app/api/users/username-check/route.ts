// File: app/api/users/username-check/route.ts
// Purpose: Whether a username is free (case-insensitive), with one free alternative when it is not.
// Used by: The settings form, per keystroke.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { checkUsername } from '@/lib/services/UserQueryService';

const MIN_USERNAME_LENGTH = 3;

export async function GET(request: NextRequest) {
    try {
        // Unauthenticated and reveals whether a username exists: an enumeration
        // oracle, so it is bounded at 60/min.
        const limited = await rateLimitGuard(
            request,
            { key: 'users:username-check', limit: 60, windowMs: 60_000 },
            'Too many username checks. Please slow down.',
        );
        if (limited) return limited;

        const username = (request.nextUrl.searchParams.get('username') || '').trim();
        if (username.length < MIN_USERNAME_LENGTH) {
            return NextResponse.json(
                {
                    error: `Username must be at least ${MIN_USERNAME_LENGTH} characters`,
                    available: false,
                    suggestions: [],
                },
                { status: 400 },
            );
        }

        await connectDB();
        return NextResponse.json(await checkUsername(username, await getAuthUser(request)));
    } catch (error) {
        return handleApiError(error, 'Failed to check username');
    }
}
