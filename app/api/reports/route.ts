// File: app/api/reports/route.ts
// Purpose: POST files a report about a user, story, chapter or comment.
// Used by: The report dialog.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId } from '@/lib/api/validation';
import { createReport, normalizeReasonCode, type ReportSubjectType } from '@/lib/services/ReportService';

const SUBJECT_TYPES: readonly string[] = ['user', 'story', 'chapter', 'comment'];
const DETAILS_MAX_LENGTH = 1500;

const lowerTrim = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

/** Client-supplied, so only a short token is kept; anything else is replaced. */
function correlationIdFrom(request: NextRequest): string {
    const header = request.headers.get('x-correlation-id');
    return header && /^[A-Za-z0-9_-]{1,64}$/.test(header) ? header : crypto.randomUUID();
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'reports:create', limit: 20, windowMs: 60_000 },
            'Too many reports submitted. Please wait a moment and try again.',
        );
        if (limited) return limited;

        const reporter = await requireAuthUser(request);
        await connectDB();
        const payload = await readJsonObject(request);

        const subjectType = lowerTrim(payload.subjectType);
        const subjectId = typeof payload.subjectId === 'string' ? payload.subjectId.trim() : '';
        if (!SUBJECT_TYPES.includes(subjectType)) throw new HttpError(400, 'Invalid report subject type');
        if (!isValidObjectId(subjectId)) throw new HttpError(400, 'Invalid report subject id');

        const { reportId, deduplicated } = await createReport(reporter._id, {
            subjectType: subjectType as ReportSubjectType,
            subjectId,
            reasonCode: normalizeReasonCode(lowerTrim(payload.reasonCode)),
            details: typeof payload.details === 'string' ? payload.details.trim().slice(0, DETAILS_MAX_LENGTH) : '',
            correlationId: correlationIdFrom(request),
        });

        return deduplicated
            ? NextResponse.json({
                  message: 'You already submitted a report for this item recently.',
                  reportId,
                  deduplicated: true,
              })
            : NextResponse.json({ message: 'Report submitted successfully', reportId }, { status: 201 });
    } catch (error) {
        return handleApiError(error, 'Failed to submit report');
    }
}
