'use client';

import { useState, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Glide, TAB_UNDERLINE } from '@/components/motion/client';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Clock, BookOpen, User, Calendar, GitPullRequest, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { apiFetch, errorMessage } from '@/lib/client/api';
import { AuthSwitch } from '@/components/auth/AuthSwitch';
import { PageSkeleton } from '@/components/skeletons/PageSkeleton';

interface MergeRequest {
    _id: string;
    story: {
        _id: string;
        title: string;
    };
    contributor: {
        username: string;
        displayName: string;
    };
    parentChapter: {
        _id: string;
        chapterNumber: string;
        title: string;
        slug?: string;
    };
    proposedChapter: {
        _id?: string;
        title: string;
        content: string;
        chapterNumber: string;
        slug?: string;
    };
    status: 'pending' | 'accepted' | 'rejected';
    reviewNotes?: string;
    /** True when the viewer owns the parent chapter and so decides this pitch. */
    canReview?: boolean;
    createdAt: string;
}

type MergeRequestPage = {
    mergeRequests: MergeRequest[];
    hasMore?: boolean;
    nextCursor?: string | null;
    counts?: Record<string, number>;
};

export default function MergeRequestDashboard() {
    const router = useRouter();
    const { user } = useAuth();
    const [requests, setRequests] = useState<MergeRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('pending');
    const [processingId, setProcessingId] = useState<string | null>(null);
    const [counts, setCounts] = useState<Record<string, number> | null>(null);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [cursor, setCursor] = useState<string | null>(null);
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
    const [actionError, setActionError] = useState<string | null>(null);

    useEffect(() => {
        if (user) {
            fetchMergeRequests();
        }
    }, [user, activeTab]);

    const fetchMergeRequests = async () => {
        try {
            setLoading(true);
            const data = await apiFetch<MergeRequestPage>(`/api/merge-requests?status=${activeTab}&includeCounts=1`, {
                cache: 'no-store',
            });
            setRequests(data.mergeRequests);
            setHasMore(Boolean(data.hasMore));
            setCursor(data.nextCursor ?? null);
            if (data.counts) setCounts(data.counts);
        } catch (error) {
            console.error('Failed to fetch merge requests:', error);
        } finally {
            setLoading(false);
        }
    };

    const loadMore = async () => {
        // No cursor means the server reported no further pages.
        if (!cursor || loadingMore) return;

        setLoadingMore(true);
        try {
            const data = await apiFetch<MergeRequestPage>(
                `/api/merge-requests?status=${activeTab}&cursor=${encodeURIComponent(cursor)}`,
                { cache: 'no-store' },
            );
            setRequests((prev) => [...prev, ...data.mergeRequests]);
            setHasMore(Boolean(data.hasMore));
            setCursor(data.nextCursor ?? null);
        } catch (error) {
            console.error('Failed to load more merge requests:', error);
        } finally {
            setLoadingMore(false);
        }
    };

    const handleAction = async (requestId: string, action: 'accept' | 'reject') => {
        if (!user || processingId) return; // Prevent concurrent actions

        setProcessingId(requestId);
        setActionError(null);

        // ✅ CRITICAL: Capture previous state inside setState to avoid stale closure
        let rollbackState: MergeRequest[] = [];

        setRequests((prev) => {
            rollbackState = prev; // Capture current state for rollback
            return prev.map((r) =>
                r._id === requestId ? { ...r, status: action === 'accept' ? 'accepted' : ('rejected' as const) } : r,
            );
        });

        try {
            await apiFetch(`/api/merge-requests/${requestId}/${action}`, { method: 'POST' });
            // Refresh the list rather than trusting a partial mergeRequest payload.
            await fetchMergeRequests();
        } catch (error) {
            console.error(`Failed to ${action} merge request:`, error);
            setRequests(rollbackState);
            setActionError(errorMessage(error, `Could not ${action} this pitch`));
            // The pitch may have been decided elsewhere; show the real state.
            await fetchMergeRequests();
        } finally {
            setProcessingId(null);
        }
    };

    const toggleExpanded = (requestId: string) => {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(requestId)) {
                next.delete(requestId);
            } else {
                next.add(requestId);
            }
            return next;
        });
    };

    if (!user) {
        // Signed-in readers see a skeleton while the session check finishes, never the prompt.
        return (
            <MainLayout>
                <AuthSwitch
                    signedIn={<PageSkeleton />}
                    signedOut={
                        <>
                            <div className="p-8 text-center space-y-4">
                                <h1 className="text-2xl font-bold text-foreground">Please log in to view pitches</h1>
                                <Button onClick={() => router.push('/')} variant="outline" className="border-border">
                                    Go Home
                                </Button>
                            </div>
                        </>
                    }
                />
            </MainLayout>
        );
    }

    const pendingCount = counts?.pending ?? requests.filter((r) => r.status === 'pending').length;
    const totalCount = counts ? Object.values(counts).reduce((sum, val) => sum + (val || 0), 0) : requests.length;

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-4 py-2 gap-8">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-9 w-9"
                        onClick={() => router.back()}
                        aria-label="Go back"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-bold text-foreground leading-tight">Pitches</h1>
                        <p className="text-xs text-muted-foreground">{totalCount} contributions</p>
                    </div>
                </header>

                <div className="w-full">
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                        <TabsList className="bg-transparent border-b border-border w-full justify-start h-auto p-0 rounded-none">
                            {['pending', 'accepted', 'rejected'].map((tab) => (
                                <TabsTrigger
                                    key={tab}
                                    value={tab}
                                    className="flex-1 px-4 py-4 text-[15px] font-bold capitalize transition-colors relative group data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground text-muted-foreground hover:bg-card/50"
                                >
                                    <span>{tab}</span>
                                    {tab === 'pending' && pendingCount > 0 && (
                                        <span className="ml-2 px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-black">
                                            {pendingCount}
                                        </span>
                                    )}
                                    {activeTab === tab && (
                                        <Glide group="pitch-tabs" stretch className={TAB_UNDERLINE} />
                                    )}
                                </TabsTrigger>
                            ))}
                        </TabsList>

                        <div className="p-0">
                            <TabsContent value={activeTab} className="m-0 border-none space-y-4">
                                {actionError && (
                                    <div
                                        role="alert"
                                        className="mx-4 mt-4 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-3"
                                    >
                                        {actionError}
                                    </div>
                                )}
                                {loading ? (
                                    <div className="text-center py-20">
                                        <p className="text-muted-foreground animate-pulse">Loading pitches...</p>
                                    </div>
                                ) : requests.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-20 border border-dashed border-border rounded-2xl bg-card/10">
                                        <Clock className="h-10 w-10 text-muted-foreground/20 mb-4" />
                                        <p className="text-muted-foreground text-[15px]">No contributions found</p>
                                    </div>
                                ) : (
                                    requests
                                        .filter((r) => r.status === activeTab)
                                        .map((request) => {
                                            const isExpanded = expandedIds.has(request._id);
                                            const hasParent = !!request.parentChapter?._id;
                                            const hasProposed = !!request.proposedChapter?._id;
                                            const isStale = !hasParent || !hasProposed;
                                            return (
                                                <div
                                                    key={request._id}
                                                    className="group relative rounded-none border border-border bg-card/30 hover:bg-card/50 transition-all duration-300 p-6 space-y-6 w-full"
                                                >
                                                    <div className="space-y-4">
                                                        <div className="flex items-start justify-between">
                                                            <div className="space-y-1">
                                                                <Link
                                                                    href={`/stories/${request.story._id}`}
                                                                    className="text-lg font-black text-foreground hover:text-primary transition-colors"
                                                                >
                                                                    {request.story.title}
                                                                </Link>
                                                                <div className="flex items-center gap-3 text-[14px] text-muted-foreground">
                                                                    <div className="flex items-center gap-1">
                                                                        <User className="h-3.5 w-3.5" />
                                                                        <span>
                                                                            by{' '}
                                                                            <span className="font-bold text-foreground">
                                                                                {request.contributor?.displayName ||
                                                                                    request.contributor?.username ||
                                                                                    'Unknown User'}
                                                                            </span>
                                                                        </span>
                                                                    </div>
                                                                    <span>•</span>
                                                                    <div className="flex items-center gap-1">
                                                                        <Calendar className="h-3.5 w-3.5" />
                                                                        <span>
                                                                            {new Date(
                                                                                request.createdAt,
                                                                            ).toLocaleDateString()}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div
                                                                className={cn(
                                                                    'px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest border',
                                                                    request.status === 'pending'
                                                                        ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                                                                        : request.status === 'accepted'
                                                                          ? 'bg-green-500/10 text-green-500 border-green-500/20'
                                                                          : 'bg-red-500/10 text-red-500 border-red-500/20',
                                                                )}
                                                            >
                                                                {request.status}
                                                            </div>
                                                        </div>

                                                        {!isStale && (
                                                            <div className="grid md:grid-cols-2 gap-4">
                                                                <div className="p-4 rounded-xl border border-border bg-background/50 space-y-2">
                                                                    <h4 className="text-[11px] font-black text-muted-foreground uppercase flex items-center gap-2">
                                                                        <GitPullRequest className="h-3 w-3" />
                                                                        Path Point
                                                                    </h4>
                                                                    <div>
                                                                        <div className="text-xs text-primary font-bold">
                                                                            Episode{' '}
                                                                            {request.parentChapter?.chapterNumber ||
                                                                                '?'}
                                                                        </div>
                                                                        <div className="text-[15px] text-foreground font-bold">
                                                                            {request.parentChapter?.title ||
                                                                                'Unknown Episode'}
                                                                        </div>
                                                                    </div>
                                                                    {request.parentChapter?._id && (
                                                                        <Link
                                                                            href={`/stories/${request.story._id}/chapters/${request.parentChapter.slug || request.parentChapter._id}`}
                                                                            className="inline-flex text-xs font-bold text-primary hover:text-primary/80"
                                                                        >
                                                                            Open chapter
                                                                        </Link>
                                                                    )}
                                                                </div>

                                                                <div className="p-4 rounded-xl border border-border bg-background/50 space-y-2">
                                                                    <h4 className="text-[11px] font-black text-muted-foreground uppercase flex items-center gap-2">
                                                                        <BookOpen className="h-3 w-3" />
                                                                        Proposed Change
                                                                    </h4>
                                                                    <div>
                                                                        <div className="text-xs text-primary font-bold">
                                                                            Episode{' '}
                                                                            {request.proposedChapter?.chapterNumber ||
                                                                                '?'}
                                                                        </div>
                                                                        <div className="text-[15px] text-foreground font-bold">
                                                                            {request.proposedChapter?.title ||
                                                                                'Untitled'}
                                                                        </div>
                                                                    </div>
                                                                    {request.proposedChapter?._id && (
                                                                        <Link
                                                                            href={`/stories/${request.story._id}/chapters/${request.proposedChapter.slug || request.proposedChapter._id}`}
                                                                            className="inline-flex text-xs font-bold text-primary hover:text-primary/80"
                                                                        >
                                                                            Open proposed
                                                                        </Link>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                        {isStale && (
                                                            <div className="p-4 rounded-xl border border-border bg-card/20 text-[13px] text-muted-foreground">
                                                                This request was closed because its chapter or parent is
                                                                no longer available.
                                                            </div>
                                                        )}

                                                        {hasProposed ? (
                                                            <>
                                                                <div
                                                                    className={cn(
                                                                        'p-4 rounded-xl border border-border bg-card/20 italic text-[14px] text-muted-foreground/80 leading-relaxed',
                                                                        isExpanded ? '' : 'line-clamp-3',
                                                                    )}
                                                                >
                                                                    "
                                                                    {request.proposedChapter?.content ||
                                                                        'No content provided'}
                                                                    "
                                                                </div>
                                                                {request.proposedChapter?.content &&
                                                                    request.proposedChapter.content.length > 220 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => toggleExpanded(request._id)}
                                                                            className="text-xs font-bold text-primary hover:text-primary/80"
                                                                        >
                                                                            {isExpanded ? 'Show less' : 'Read full'}
                                                                        </button>
                                                                    )}
                                                            </>
                                                        ) : null}

                                                        {request.reviewNotes && (
                                                            <div className="p-4 rounded-xl border border-dashed border-border bg-card/5">
                                                                <h4 className="text-[11px] font-black text-muted-foreground uppercase mb-2">
                                                                    Reviewer Notes
                                                                </h4>
                                                                <p className="text-[14px] text-muted-foreground">
                                                                    {request.reviewNotes}
                                                                </p>
                                                            </div>
                                                        )}
                                                        {request.status === 'pending' && !request.canReview && (
                                                            <p className="text-xs font-bold text-muted-foreground pt-2">
                                                                Waiting for the story author to review.
                                                            </p>
                                                        )}

                                                        {request.status === 'pending' && request.canReview && (
                                                            <div className="flex gap-3 pt-2">
                                                                <Button
                                                                    onClick={() => handleAction(request._id, 'accept')}
                                                                    disabled={processingId === request._id}
                                                                    className="flex-1 bg-foreground text-background hover:bg-foreground/90 font-black rounded-lg h-10 text-sm"
                                                                >
                                                                    {processingId === request._id
                                                                        ? 'Merging...'
                                                                        : 'Accept & Merge'}
                                                                </Button>
                                                                <Button
                                                                    onClick={() => handleAction(request._id, 'reject')}
                                                                    disabled={processingId === request._id}
                                                                    variant="outline"
                                                                    className="flex-1 border-destructive/20 text-destructive hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 font-black rounded-lg h-10 text-sm"
                                                                >
                                                                    Reject
                                                                </Button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                )}
                                {!loading && hasMore && (
                                    <div className="pt-2 text-center">
                                        <Button
                                            onClick={loadMore}
                                            disabled={loadingMore}
                                            variant="outline"
                                            className="rounded-lg h-10 text-sm font-black"
                                        >
                                            {loadingMore ? 'Loading…' : 'Load older requests'}
                                        </Button>
                                    </div>
                                )}
                            </TabsContent>
                        </div>
                    </Tabs>
                </div>
            </div>
        </MainLayout>
    );
}
