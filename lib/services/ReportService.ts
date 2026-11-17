// User reports of content or accounts, triaged by severity with an SLA, deduplicated per reporter.

import type { Types } from 'mongoose';
import Report, { type ReportSeverity } from '@/lib/models/Report';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import Comment from '@/lib/models/Comment';
import User from '@/lib/models/User';
import { HttpError } from '@/lib/api/transaction';

export type ReportSubjectType = 'user' | 'story' | 'chapter' | 'comment';

const REASON_SEVERITY: Record<string, ReportSeverity> = {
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

const SLA_HOURS: Record<ReportSeverity, number> = { low: 48, medium: 24, high: 12, critical: 4 };
const HOUR_MS = 60 * 60 * 1000;
const DEDUPE_WINDOW_MS = 24 * HOUR_MS;

/** Unknown reasons are filed as `other` rather than refused. */
export function normalizeReasonCode(raw: string): string {
    // hasOwn, not `in`: inherited keys like `constructor` are not reasons.
    return Object.hasOwn(REASON_SEVERITY, raw) ? raw : 'other';
}

const SUBJECT_MODELS = { story: Story, chapter: Chapter, comment: Comment, user: User } as const;

export interface NewReport {
    subjectType: ReportSubjectType;
    subjectId: string;
    reasonCode: string;
    details: string;
    correlationId: string;
}

/**
 * Files a report. A repeat of an open report by the same reporter for the same
 * subject and reason within a day returns the existing one instead.
 */
export async function createReport(reporterId: Types.ObjectId, input: NewReport) {
    const model = SUBJECT_MODELS[input.subjectType] as typeof Story;
    if (!(await model.exists({ _id: input.subjectId }))) throw new HttpError(404, 'Reported item not found');

    const existing = await Report.findOne({
        reporterUserId: reporterId,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        reasonCode: input.reasonCode,
        state: { $in: ['open', 'triage', 'investigation'] },
        createdAt: { $gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
    }).lean();
    if (existing) return { reportId: existing._id.toString(), deduplicated: true };

    const severity = REASON_SEVERITY[input.reasonCode] || 'low';
    const report = await Report.create({
        reporterUserId: reporterId,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        reasonCode: input.reasonCode,
        details: input.details || undefined,
        severity,
        state: 'open',
        slaDueAt: new Date(Date.now() + SLA_HOURS[severity] * HOUR_MS),
        correlationId: input.correlationId,
        evidenceSnapshots: input.details ? [{ type: 'text', text: input.details, capturedAt: new Date() }] : [],
        internalNotes: [],
    });
    return { reportId: report._id.toString(), deduplicated: false };
}
