// File: app/api/reads/route.ts
// Purpose: Records story views, chapter reads and 30-second chapter "dwells", for public counters and recommendations.
// Used by: useReadTracking (story and chapter pages) and useDwellTracking (chapter pages).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId } from '@/lib/api/validation';
import { trackRead } from '@/lib/services/ReadService';

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'reads:track', limit: 120, windowMs: 60_000 },
            'Too many read events. Please try again later.',
        );
        if (limited) return limited;

        await connectDB();
        const viewer = await getAuthUser(request);
        const { targetType, targetId, event } = await readJsonObject(request);

        if (!targetType || !targetId) throw new HttpError(400, 'targetType and targetId are required');
        if (targetType !== 'story' && targetType !== 'chapter') {
            throw new HttpError(400, 'targetType must be either "story" or "chapter"');
        }
        if (typeof targetId !== 'string' || !isValidObjectId(targetId))
            throw new HttpError(400, 'Invalid targetId format');

        const reads = await trackRead(
            { targetType, targetId, event: event === 'dwell' ? 'dwell' : undefined },
            getClientIp(request),
            viewer?._id.toString(),
        );
        return NextResponse.json(reads === undefined ? { success: true } : { success: true, reads }, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        return handleApiError(error, 'Failed to track read');
    }
}
