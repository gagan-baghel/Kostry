export type ReportSubjectType = 'story' | 'chapter' | 'comment' | 'user';

export type ReportReasonCode =
    | 'spam'
    | 'harassment'
    | 'hate_speech'
    | 'sexual_content'
    | 'violence'
    | 'copyright'
    | 'impersonation'
    | 'misinformation'
    | 'other';

export interface ReportReasonOption {
    code: ReportReasonCode;
    label: string;
    description: string;
}

export interface SubmitReportInput {
    subjectType: ReportSubjectType;
    subjectId: string;
    reasonCode: ReportReasonCode;
    details?: string;
}

export interface SubmitReportResult {
    message: string;
    reportId?: string;
    deduplicated?: boolean;
}

export const REPORT_REASON_OPTIONS: ReportReasonOption[] = [
    { code: 'spam', label: 'Spam', description: 'Promotional, repetitive, or abusive posting.' },
    { code: 'harassment', label: 'Harassment', description: 'Bullying, threats, or targeted abuse.' },
    { code: 'hate_speech', label: 'Hate speech', description: 'Attacks on protected groups or identities.' },
    { code: 'sexual_content', label: 'Sexual content', description: 'Explicit sexual material or exploitation.' },
    { code: 'violence', label: 'Violence', description: 'Graphic harm, violent threats, or glorification.' },
    { code: 'copyright', label: 'Copyright', description: 'Potentially infringing copied material.' },
    { code: 'impersonation', label: 'Impersonation', description: 'Pretending to be another person or brand.' },
    { code: 'misinformation', label: 'Misinformation', description: 'False claims that may mislead readers.' },
    { code: 'other', label: 'Other', description: 'Anything else that needs moderator review.' },
];

export async function submitReport(input: SubmitReportInput): Promise<SubmitReportResult> {
    const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error || 'Failed to submit report');
    }

    return data;
}
