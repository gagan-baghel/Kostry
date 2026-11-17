// File: app/api/chapters/[id]/archive/route.ts
// Purpose: POST runs `archiveChapter` (lib/services/ChapterLifecycleService) for the signed-in user, then purges the story's caches.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { revalidateStory } from '@/lib/cache-tags';
import { archiveChapter } from '@/lib/services/ChapterLifecycleService';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:archive', limit: 20, windowMs: 60_000 },
            'Too many archive requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const changed = await archiveChapter((await context.params).id, user);
        // Purge before responding so the story page and branch map reflect the change.
        if (changed) revalidateStory(changed);

        return NextResponse.json({ success: true, archived: true });
    } catch (error) {
        return handleApiError(error, 'Failed to archive chapter');
    }
}
