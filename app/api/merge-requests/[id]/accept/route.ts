// File: app/api/merge-requests/[id]/accept/route.ts
// Purpose: POST — Accepts a pending pitch into canon. Only the parent chapter's owner may decide.

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revalidateStory } from '@/lib/cache-tags';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { decideMergeRequest } from '@/lib/services/MergeRequestService';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'merge-requests:accept', limit: 30, windowMs: 60_000 },
            'Too many merge actions. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { id } = await context.params;
        const user = await requireAuthUser(request);
        const result = await decideMergeRequest(id, user, 'accept');

        revalidatePath('/dashboard/merge-requests');
        // Either decision makes the chapter visible on the story page and branch map.
        revalidateStory({ storyId: result.storyId, storySlug: result.storySlug });
        return NextResponse.json(result.body);
    } catch (error) {
        return handleApiError(error, 'Failed to accept merge request');
    }
}
