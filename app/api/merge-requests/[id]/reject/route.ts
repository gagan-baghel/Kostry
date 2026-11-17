// File: app/api/merge-requests/[id]/reject/route.ts
// Purpose: POST — Rejects a pending pitch: it is published as the contributor's own alternate (fan-fiction) branch, not deleted. Only the parent chapter's owner may decide.

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revalidateStory } from '@/lib/cache-tags';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { decideMergeRequest } from '@/lib/services/MergeRequestService';
import { HttpError } from '@/lib/api/transaction';
import { validateStringField } from '@/lib/api/validation';

/** The body is optional; when present, `reviewNotes` must be a string of at most 1000 characters. */
async function readReviewNotes(request: NextRequest): Promise<string> {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return '';
    }
    const notes = (body as { reviewNotes?: unknown } | null)?.reviewNotes;
    if (notes === undefined) return '';
    const check = validateStringField(notes, { field: 'Review notes', max: 1000, allowEmpty: true });
    if (!check.ok) throw new HttpError(400, check.error);
    return check.value;
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'merge-requests:reject', limit: 30, windowMs: 60_000 },
            'Too many merge actions. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { id } = await context.params;
        const user = await requireAuthUser(request);
        const result = await decideMergeRequest(id, user, 'reject', await readReviewNotes(request));

        revalidatePath('/dashboard/merge-requests');
        // Either decision makes the chapter visible on the story page and branch map.
        revalidateStory({ storyId: result.storyId, storySlug: result.storySlug });
        return NextResponse.json(result.body);
    } catch (error) {
        return handleApiError(error, 'Failed to reject merge request');
    }
}
