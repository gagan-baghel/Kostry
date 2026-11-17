// File: app/api/users/[username]/contributions/route.ts
// Purpose: Chapters the user wrote into other people's stories, plus their fan-fiction. The owner also sees pending and archived ones.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { listUserWorks } from '@/lib/services/UserQueryService';

export async function GET(request: NextRequest, context: { params: Promise<{ username: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:contributions', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { username } = await context.params;
        const contributions = await listUserWorks(username, 'contributions', await getAuthUser(request));
        return NextResponse.json({ contributions });
    } catch (error) {
        return handleApiError(error, 'Failed to get contributions');
    }
}
