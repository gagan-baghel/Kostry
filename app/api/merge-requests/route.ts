// File: app/api/merge-requests/route.ts
// Purpose: GET lists the merge requests the user may see (incoming reviews and outgoing pitches), optionally with per-status counts.
// Used by: The dashboard's merge request page.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { listMergeRequests } from '@/lib/services/MergeRequestService';

function optionalId(searchParams: URLSearchParams, name: string): string | null {
    const value = searchParams.get(name);
    if (value && !isValidObjectId(value)) throw new HttpError(400, `${name} is invalid`);
    return value;
}

const STATUSES: readonly string[] = ['pending', 'accepted', 'rejected'];

function optionalStatus(value: string | null): string | null {
    if (value && !STATUSES.includes(value)) throw new HttpError(400, 'status is invalid');
    return value;
}

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'merge-requests:list', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const { searchParams } = new URL(request.url);
        const result = await listMergeRequests(user, {
            storyId: optionalId(searchParams, 'storyId'),
            submitter: optionalId(searchParams, 'submitter'),
            cursor: optionalId(searchParams, 'cursor'),
            status: optionalStatus(searchParams.get('status')),
            includeCounts: searchParams.get('includeCounts') === '1',
        });
        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch merge requests');
    }
}
