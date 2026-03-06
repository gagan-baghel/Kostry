import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import connectDB from '@/lib/mongodb';
import Report from '@/lib/models/Report';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Comment from '@/lib/models/Comment';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import { checkRateLimit } from '@/lib/rate-limit';

const allowedReasonCodes = new Set([
    'spam',
    'harassment',
    'hate_speech',
    'sexual_content',
    'violence',
    'copyright',
    'impersonation',
    'misinformation',
    'other',
]);

const severityByReason: Record<string, 'low' | 'medium' | 'high' | 'critical'> = {
    spam: 'low',
    other: 'low',
    misinformation: 'medium',
    copyright: 'medium',
    impersonation: 'high',
    harassment: 'high',
    sexual_content: 'high',
    hate_speech: 'critical',
    violence: 'critical',
};

const slaHoursBySeverity: Record<'low' | 'medium' | 'high' | 'critical', number> = {
    low: 48,
    medium: 24,
    high: 12,
    critical: 4,
};

async function ensureSubjectExists(subjectType: string, subjectId: string) {
    switch (subjectType) {
        case 'story':
            return !!(await Story.exists({ _id: subjectId }));
        case 'chapter':
            return !!(await Chapter.exists({ _id: subjectId }));
        case 'comment':
            return !!(await Comment.exists({ _id: subjectId }));
        case 'user':
            return !!(await User.exists({ _id: subjectId }));
        default:
            return false;
    }
}

export async function POST(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'reports:create',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many reports submitted. Please wait a moment and try again.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        const reporter = await getAuthUser(request);
        if (!reporter) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        await connectDB();
        const payload = await request.json();

        const subjectType = typeof payload.subjectType === 'string' ? payload.subjectType.trim().toLowerCase() : '';
        const subjectId = typeof payload.subjectId === 'string' ? payload.subjectId.trim() : '';
        const reasonCodeRaw = typeof payload.reasonCode === 'string' ? payload.reasonCode.trim().toLowerCase() : '';
        const details = typeof payload.details === 'string' ? payload.details.trim().slice(0, 1500) : '';

        if (!['user', 'story', 'chapter', 'comment'].includes(subjectType)) {
            return NextResponse.json({ error: 'Invalid report subject type' }, { status: 400 });
        }
        if (!isValidObjectId(subjectId)) {
            return NextResponse.json({ error: 'Invalid report subject id' }, { status: 400 });
        }

        const reasonCode = allowedReasonCodes.has(reasonCodeRaw) ? reasonCodeRaw : 'other';

        const exists = await ensureSubjectExists(subjectType, subjectId);
        if (!exists) {
            return NextResponse.json({ error: 'Reported item not found' }, { status: 404 });
        }

        const recentWindow = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const existingReport = await Report.findOne({
            reporterUserId: reporter._id,
            subjectType,
            subjectId,
            reasonCode,
            state: { $in: ['open', 'triage', 'investigation'] },
            createdAt: { $gte: recentWindow },
        }).lean();

        if (existingReport) {
            return NextResponse.json(
                { message: 'You already submitted a report for this item recently.', reportId: existingReport._id.toString(), deduplicated: true },
                { status: 200 }
            );
        }

        const severity = severityByReason[reasonCode] || 'low';
        const slaDueAt = new Date(Date.now() + slaHoursBySeverity[severity] * 60 * 60 * 1000);
        const correlationId = request.headers.get('x-correlation-id') || crypto.randomUUID();

        const report = await Report.create({
            reporterUserId: reporter._id,
            subjectType,
            subjectId,
            reasonCode,
            details: details || null,
            severity,
            state: 'open',
            slaDueAt,
            correlationId,
            evidenceSnapshots: details
                ? [{ type: 'text', text: details, capturedAt: new Date() }]
                : [],
            internalNotes: [],
        });

        return NextResponse.json({
            message: 'Report submitted successfully',
            reportId: report._id.toString(),
        }, { status: 201 });
    } catch (error: any) {
        console.error('Create report error:', error);
        return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 });
    }
}
