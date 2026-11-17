// File: app/api/users/[username]/follow/route.ts
// Purpose: POST follows or unfollows the user and returns the new state and counts.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { revalidateSuggestions } from '@/lib/cache-tags';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { toggleFollow } from '@/lib/services/UserQueryService';

export async function POST(request: NextRequest, context: { params: Promise<{ username: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'follow:toggle', limit: 60, windowMs: 60_000 },
            'Too many follow requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const result = await toggleFollow(user, (await context.params).username);
        revalidateSuggestions(user._id.toString());
        return NextResponse.json(result);
    } catch (error) {
        return handleApiError(error, 'Failed to update follow status');
    }
}
