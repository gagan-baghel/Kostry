// File: app/api/stories/[id]/universe/route.ts
// Purpose: Every chapter of a story the viewer may see on the branch map, grouped by branch type with counts.
// Used by: The story universe page.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { getStoryUniverse } from '@/lib/services/ChapterService';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:universe', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { id } = await context.params;
        const universe = await getStoryUniverse(id, await getAuthUser(request));
        if (!universe) {
            return NextResponse.json({ error: 'Story not found' }, { status: 404 });
        }
        return NextResponse.json(universe, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch universe data');
    }
}
