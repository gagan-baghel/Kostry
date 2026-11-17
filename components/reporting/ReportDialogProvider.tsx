'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
    REPORT_REASON_OPTIONS,
    type ReportReasonCode,
    type ReportSubjectType,
    type SubmitReportResult,
    submitReport,
} from '@/lib/reporting/client';
import { cn } from '@/lib/utils';
import { errorMessage as messageOf } from '@/lib/client/api';

interface OpenReportDialogInput {
    subjectType: ReportSubjectType;
    subjectId: string;
    label: string;
}

type OpenReportDialog = (input: OpenReportDialogInput) => Promise<SubmitReportResult | null>;
type ActiveRequest = OpenReportDialogInput;

const ReportDialogContext = createContext<OpenReportDialog | null>(null);

function normalizeReportLabel(label: string) {
    const trimmed = label.trim();
    return trimmed || 'content';
}

export function ReportDialogProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const pathname = usePathname();
    const resolverRef = useRef<((value: SubmitReportResult | null) => void) | null>(null);
    const [activeRequest, setActiveRequest] = useState<ActiveRequest | null>(null);
    const [reasonCode, setReasonCode] = useState<ReportReasonCode>('other');
    const [details, setDetails] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [successResult, setSuccessResult] = useState<SubmitReportResult | null>(null);

    const resetDialogState = useCallback(() => {
        setActiveRequest(null);
        setReasonCode('other');
        setDetails('');
        setSubmitting(false);
        setErrorMessage('');
        setSuccessResult(null);
    }, []);

    const resolveAndReset = useCallback(
        (value: SubmitReportResult | null) => {
            const resolver = resolverRef.current;
            resolverRef.current = null;
            resetDialogState();
            resolver?.(value);
        },
        [resetDialogState],
    );

    const openReportDialog = useCallback<OpenReportDialog>((input) => {
        if (resolverRef.current) {
            resolverRef.current(null);
        }

        setReasonCode('other');
        setDetails('');
        setSubmitting(false);
        setErrorMessage('');
        setSuccessResult(null);
        setActiveRequest({
            subjectType: input.subjectType,
            subjectId: input.subjectId,
            label: normalizeReportLabel(input.label),
        });

        return new Promise((resolve) => {
            resolverRef.current = resolve;
        });
    }, []);

    const handleOpenChange = useCallback(
        (open: boolean) => {
            if (open || submitting) {
                return;
            }

            resolveAndReset(successResult);
        },
        [resolveAndReset, submitting, successResult],
    );

    const handleSubmit = useCallback(
        async (event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();

            if (!activeRequest || !user || submitting) {
                return;
            }

            setSubmitting(true);
            setErrorMessage('');

            try {
                const result = await submitReport({
                    subjectType: activeRequest.subjectType,
                    subjectId: activeRequest.subjectId,
                    reasonCode,
                    details: details.trim(),
                });

                setSuccessResult(result);
            } catch (error) {
                setErrorMessage(messageOf(error, 'Unable to submit report right now.'));
            } finally {
                setSubmitting(false);
            }
        },
        [activeRequest, details, reasonCode, submitting, user],
    );

    const handleCancel = useCallback(() => {
        if (submitting) {
            return;
        }

        resolveAndReset(successResult);
    }, [resolveAndReset, submitting, successResult]);

    const contextValue = useMemo(() => openReportDialog, [openReportDialog]);
    const loginHref = pathname ? `/login?next=${encodeURIComponent(pathname)}` : '/login';
    const dialogLabel = normalizeReportLabel(activeRequest?.label || 'content');
    const isOpen = activeRequest !== null;
    const isLoginRequired = isOpen && !user && !successResult;
    const isSuccess = Boolean(successResult);

    return (
        <ReportDialogContext.Provider value={contextValue}>
            {children}
            <Dialog open={isOpen} onOpenChange={handleOpenChange}>
                <DialogContent
                    className="max-w-xl border-border/70 bg-background/98 p-0 sm:max-w-2xl"
                    showCloseButton={!submitting}
                >
                    {isLoginRequired ? (
                        <div className="space-y-6 p-6 sm:p-7">
                            <DialogHeader className="space-y-2 text-left">
                                <DialogTitle>Log in to report {dialogLabel}</DialogTitle>
                                <DialogDescription>
                                    Reporting is available to signed-in members so moderators can follow up when needed.
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter className="gap-3 sm:justify-between">
                                <Button type="button" variant="outline" onClick={handleCancel}>
                                    Close
                                </Button>
                                <Button asChild>
                                    <Link href={loginHref} onClick={handleCancel}>
                                        Go to login
                                    </Link>
                                </Button>
                            </DialogFooter>
                        </div>
                    ) : isSuccess ? (
                        <div className="space-y-6 p-6 sm:p-7">
                            <DialogHeader className="space-y-2 text-left">
                                <DialogTitle>
                                    {successResult?.deduplicated ? 'Report already received' : 'Report submitted'}
                                </DialogTitle>
                                <DialogDescription>
                                    {successResult?.message || `Our moderators will review this ${dialogLabel}.`}
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <Button type="button" onClick={() => resolveAndReset(successResult)}>
                                    Done
                                </Button>
                            </DialogFooter>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-6 p-6 sm:p-7">
                            <DialogHeader className="space-y-2 text-left">
                                <DialogTitle>Report {dialogLabel}</DialogTitle>
                                <DialogDescription>
                                    Choose the closest reason and add context if it will help a moderator review faster.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-3">
                                <Label>Reason</Label>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {REPORT_REASON_OPTIONS.map((option) => {
                                        const selected = option.code === reasonCode;

                                        return (
                                            <button
                                                key={option.code}
                                                type="button"
                                                onClick={() => setReasonCode(option.code)}
                                                className={cn(
                                                    'rounded-xl border px-4 py-3 text-left transition-colors',
                                                    selected
                                                        ? 'border-primary bg-primary/10 text-foreground'
                                                        : 'border-border/70 bg-card/50 hover:border-primary/40 hover:bg-accent/40',
                                                )}
                                                aria-pressed={selected}
                                            >
                                                <div className="text-sm font-semibold">{option.label}</div>
                                                <div className="mt-1 text-xs text-muted-foreground">
                                                    {option.description}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="report-details">Details</Label>
                                <Textarea
                                    id="report-details"
                                    value={details}
                                    onChange={(event) => setDetails(event.target.value)}
                                    placeholder="Add context, links, or specific concerns. This is optional."
                                    maxLength={1500}
                                    className="min-h-28 resize-y"
                                />
                                <div className="text-xs text-muted-foreground">{details.length}/1500</div>
                            </div>

                            {errorMessage ? (
                                <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                                    {errorMessage}
                                </div>
                            ) : null}

                            <DialogFooter className="gap-3 sm:justify-between">
                                <Button type="button" variant="outline" onClick={handleCancel} disabled={submitting}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={submitting}>
                                    {submitting ? 'Submitting...' : 'Submit report'}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </ReportDialogContext.Provider>
    );
}

export function useReportDialog() {
    const context = useContext(ReportDialogContext);

    if (!context) {
        throw new Error('useReportDialog must be used within ReportDialogProvider');
    }

    return {
        openReportDialog: context,
    };
}
