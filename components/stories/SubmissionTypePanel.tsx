'use client';

import { CheckCircle2, FileText, GitBranch, Send } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SubmissionMode = 'canonical' | 'fanfiction-only' | 'choice';
export type SubmissionType = 'merge' | 'fanfiction';

/**
 * The contribute page's sidebar: explains where the new episode will land
 * (mainline, alternate, or the writer's choice between pitching and publishing).
 */
export function SubmissionTypePanel({
    parentArchived,
    submissionMode,
    submissionType,
    onSelect,
}: {
    parentArchived: boolean;
    submissionMode: SubmissionMode;
    submissionType: SubmissionType;
    onSelect: (type: SubmissionType) => void;
}) {
    return (
        <div className="sticky top-20 p-4 space-y-6">
            {/* Submission Type Card - Conditional Display */}
            {parentArchived && (
                <div className="p-5 rounded-2xl border border-destructive/20 bg-destructive/5">
                    <h3 className="font-bold text-[15px] text-foreground mb-3">Archived Episode</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                        This episode is archived. New continuations are disabled.
                    </p>
                </div>
            )}
            {submissionMode === 'canonical' ? (
                // Story Author: Show read-only "Mainline" message
                <div className="p-5 rounded-2xl border border-primary/20 bg-primary/5">
                    <h3 className="font-bold text-[15px] text-foreground mb-3 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        Submission Type
                    </h3>
                    <div className="p-4 rounded-xl bg-primary/10 border border-primary/30">
                        <div className="flex items-center gap-2 mb-2">
                            <Send className="h-4 w-4 text-primary" />
                            <h4 className="font-bold text-sm text-primary">Mainline</h4>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            As the story author, your episode will be published directly as mainline.
                        </p>
                    </div>
                </div>
            ) : submissionMode === 'fanfiction-only' ? (
                // Extending Fan-fiction: Show info message (no selector)
                <div className="p-5 rounded-2xl border border-purple-500/20 bg-purple-500/5">
                    <h3 className="font-bold text-[15px] text-foreground mb-3 flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-purple-400" />
                        Independent Timeline
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                        You&apos;re extending an alternate path. Your episode will be published as alternate.
                    </p>
                    <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/30">
                        <p className="text-xs text-muted-foreground italic">
                            Independent alternate paths cannot become mainline unless the story author extends this
                            path.
                        </p>
                    </div>
                </div>
            ) : (
                // Non-author extending canonical: Show choice selector
                <div className="p-5 rounded-2xl border border-border bg-card">
                    <h3 className="font-bold text-[15px] text-foreground mb-4 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        Submission Type
                    </h3>
                    <div className="space-y-3">
                        {/* Merge Option */}
                        <div
                            onClick={() => onSelect('merge')}
                            className={cn(
                                'cursor-pointer rounded-xl p-4 border transition-all duration-300 relative overflow-hidden group',
                                submissionType === 'merge'
                                    ? 'bg-primary/5 border-primary/40'
                                    : 'bg-card border-border hover:border-foreground/20',
                            )}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div
                                    className={cn(
                                        'p-2 rounded-lg',
                                        submissionType === 'merge'
                                            ? 'bg-primary/10 text-primary'
                                            : 'bg-muted text-muted-foreground',
                                    )}
                                >
                                    <Send className="h-4 w-4" />
                                </div>
                                {submissionType === 'merge' && <CheckCircle2 className="h-4 w-4 text-primary" />}
                            </div>
                            <h4
                                className={cn(
                                    'font-bold text-sm mb-1',
                                    submissionType === 'merge' ? 'text-primary' : 'text-foreground',
                                )}
                            >
                                Pitch
                            </h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Submit as a pitch. The story author decides whether to make it mainline.
                            </p>
                        </div>

                        {/* Fanfic Option */}
                        <div
                            onClick={() => onSelect('fanfiction')}
                            className={cn(
                                'cursor-pointer rounded-xl p-4 border transition-all duration-300 relative overflow-hidden group',
                                submissionType === 'fanfiction'
                                    ? 'bg-purple-500/5 border-purple-500/40'
                                    : 'bg-card border-border hover:border-foreground/20',
                            )}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div
                                    className={cn(
                                        'p-2 rounded-lg',
                                        submissionType === 'fanfiction'
                                            ? 'bg-purple-500/10 text-purple-400'
                                            : 'bg-muted text-muted-foreground',
                                    )}
                                >
                                    <GitBranch className="h-4 w-4" />
                                </div>
                                {submissionType === 'fanfiction' && (
                                    <CheckCircle2 className="h-4 w-4 text-purple-500" />
                                )}
                            </div>
                            <h4
                                className={cn(
                                    'font-bold text-sm mb-1',
                                    submissionType === 'fanfiction' ? 'text-purple-400' : 'text-foreground',
                                )}
                            >
                                Alternate
                            </h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Publish immediately as your own alternate path.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Writing Tips Card */}
            <div className="p-5 rounded-2xl border border-border bg-card">
                <h3 className="font-bold text-[15px] text-foreground mb-4 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    Writing Tips
                </h3>
                <ul className="space-y-3 text-[14px] text-muted-foreground list-none ml-0">
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground shrink-0">•</span>
                        <span>Match the tone of previous episodes.</span>
                    </li>
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground shrink-0">•</span>
                        <span>Focus on character development.</span>
                    </li>
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground shrink-0">•</span>
                        <span>Keep the pacing consistent.</span>
                    </li>
                    <li className="flex gap-2 text-primary/80 font-medium italic">
                        <span>Leave room for future branching!</span>
                    </li>
                </ul>
            </div>

            <div className="text-[12px] text-muted-foreground px-4 text-center">
                © 2026 Kostry · Community Standards
            </div>
        </div>
    );
}
