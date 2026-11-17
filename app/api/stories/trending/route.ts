// File: app/api/stories/trending/route.ts
// Purpose: The four top trending stories, with the viewer's like/bookmark flags.
// Working: The list itself is cached for 60s (StoryQueryService) and purged on catalogue writes; only the flags are per viewer.
// Used by: The trending card in the right sidebar (SidebarRight).

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { getSidebarTrendingStories } from '@/lib/services/StoryQueryService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:trending', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        const user = await getAuthUser(request);
        const stories = await EngagementService.withFlags(
            user?._id.toString(),
            'story',
            await getSidebarTrendingStories(),
        );

        return NextResponse.json({ stories }, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch trending stories');
    }
}
