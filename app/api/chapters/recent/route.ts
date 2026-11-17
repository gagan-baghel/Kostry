// Site-wide recent chapters (optionally only from people you follow).
// Not used by the UI; the e2e smoke test reads it as a database health probe.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { clampInt } from '@/lib/api/paginate';
import { rateLimitGuard } from '@/lib/rate-limit';
import { listRecentChapters } from '@/lib/services/ChapterService';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:recent', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { searchParams } = new URL(request.url);
        const result = await listRecentChapters(
            {
                limit: clampInt(searchParams.get('limit'), 1, 20, 6),
                cursor: searchParams.get('cursor'),
                followingOnly: searchParams.get('following') === '1',
            },
            await getAuthUser(request),
        );

        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch recent chapters');
    }
}
