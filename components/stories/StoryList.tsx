'use client';

import { useState, useEffect, useCallback, useRef, useMemo, Fragment } from 'react';
import Link from 'next/link';
import { StoryCard } from './StoryCard';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { WhoToFollow } from '@/components/explore/WhoToFollow';
import { useAuth } from '@/lib/contexts/AuthContext';

import type { FeedFeedbackKind, Story, StoryCardData } from '@/lib/types';
import { apiFetch, errorMessage, isAbortError } from '@/lib/client/api';

/** Where "Who to follow" is blended into the For You feed on small screens. */
const WHO_TO_FOLLOW_SLOT = 4;

type Dismissal = { kind: FeedFeedbackKind; authorId?: string; label: string };

async function sendFeedback(method: 'POST' | 'DELETE', kind: FeedFeedbackKind, storyId: string, authorId?: string) {
    const target: Record<string, string> = kind === 'mute_author' ? { authorId: authorId ?? '' } : { storyId };
    await (method === 'POST'
        ? apiFetch('/api/feed/feedback', { method, json: { action: kind, ...target } })
        : apiFetch(`/api/feed/feedback?${new URLSearchParams(target)}`, { method }));
}

interface StoryListProps {
    filter?: 'foryou' | 'trending' | 'new' | 'popular' | 'following';
    genre?: string;
    authorId?: string;
    search?: string;
    limit?: number;
    initialStories?: Story[];
    initialCursor?: string | null;
    variant?: 'feed' | 'profile' | 'bookmarks';
}

export function StoryList({
    filter = 'trending',
    genre,
    authorId,
    search,
    limit = 10,
    initialStories,
    initialCursor,
    variant = 'feed',
}: StoryListProps) {
    const hasInitial = Array.isArray(initialStories) && initialStories.length > 0;
    const [stories, setStories] = useState<Story[]>(initialStories || []);
    const [loading, setLoading] = useState(!hasInitial);
    const [error, setError] = useState('');
    const [cursor, setCursor] = useState<string | null>(initialCursor || null);
    const [hasMore, setHasMore] = useState(initialCursor ? true : false);
    const [loadingMore, setLoadingMore] = useState(false);
    // State, not a ref: when the list re-renders into a new node the observer
    // must move to it. A ref kept watching the detached one and scrolling
    // stopped loading.
    const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const requestSeqRef = useRef(0);
    const skippedInitialFetchRef = useRef(false);
    const { user, loading: authLoading } = useAuth();
    const userId = user?._id;
    // The server-rendered For You page is the public ranking; once we know who
    // is reading, fetch theirs. Other feeds are right from the first request.
    const viewerKey = filter === 'foryou' ? (userId ?? null) : null;
    const [dismissed, setDismissed] = useState<Record<string, Dismissal>>({});
    const [mutedAuthors, setMutedAuthors] = useState<Set<string>>(() => new Set());
    // Whose feed `stories` holds: null for the public list.
    const [loadedFor, setLoadedFor] = useState<string | null>(null);

    // PERFORMANCE: Memoize fetchStories to prevent recreation on every render
    const fetchStories = useCallback(
        async (opts?: { cursor?: string | null; append?: boolean }) => {
            const requestSeq = ++requestSeqRef.current;
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            try {
                const isAppend = opts?.append === true;
                if (isAppend) {
                    setLoadingMore(true);
                } else {
                    setLoading(true);
                    setError('');
                    setCursor(null);
                    setHasMore(true);
                }
                const params = new URLSearchParams();
                const endpoint = filter === 'foryou' ? '/api/feed' : '/api/stories';

                if (filter !== 'foryou') {
                    if (filter) params.append('sort', filter);
                    if (genre) params.append('genre', genre);
                    if (authorId) params.append('author', authorId);
                    if (search) params.append('search', search);
                }
                if (opts?.cursor) params.append('cursor', opts.cursor);
                params.append('limit', String(limit));

                const data = await apiFetch<{ stories?: Story[]; pagination?: { nextCursor?: string | null } }>(
                    `${endpoint}?${params.toString()}`,
                    { signal: controller.signal },
                );
                const incoming = data.stories || [];
                setStories((prev) => {
                    const merged = isAppend ? [...prev, ...incoming] : incoming;
                    const seen = new Set<string>();
                    return merged.filter((story) => {
                        const id = story?._id;
                        if (!id || seen.has(id)) return false;
                        seen.add(id);
                        return true;
                    });
                });
                if (!isAppend) setLoadedFor(viewerKey);
                const next = data.pagination?.nextCursor || null;
                setCursor(next);
                setHasMore(Boolean(next));
            } catch (err) {
                if (isAbortError(err)) return;
                setError(errorMessage(err, 'Failed to fetch stories'));
            } finally {
                if (requestSeq === requestSeqRef.current) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
            // viewerKey only triggers the refetch; the cookie carries the identity.
        },
        [filter, genre, authorId, search, limit, viewerKey],
    );

    useEffect(() => {
        if (hasInitial && !skippedInitialFetchRef.current) {
            skippedInitialFetchRef.current = true;
            // Server-rendered stories are the public list. Keep them only while
            // nobody is signed in; a reader who arrives signed in (client-side
            // navigation) must get their own feed, the same as after a refresh.
            if (!viewerKey) return;
        }
        fetchStories({ append: false });
    }, [fetchStories, hasInitial, viewerKey]);

    // Server-rendered first pages come from a cache shared by every visitor, so
    // they carry no personal like/bookmark state. Fill it in with one batched
    // request once we know who is looking. Later pages come from /api/stories,
    // which already includes it.
    useEffect(() => {
        if (!userId || !hasInitial || !initialStories) return;
        const ids = initialStories.map((s) => s._id).join(',');
        const controller = new AbortController();
        apiFetch<{ liked: string[]; bookmarked: string[] }>(`/api/engagement/flags?type=story&ids=${ids}`, {
            signal: controller.signal,
        })
            .then((flags) => {
                const liked = new Set(flags.liked);
                const bookmarked = new Set(flags.bookmarked);
                setStories((prev) =>
                    prev.map((s) =>
                        initialStories.some((i) => i._id === s._id)
                            ? { ...s, isLiked: liked.has(s._id), isBookmarked: bookmarked.has(s._id) }
                            : s,
                    ),
                );
            })
            .catch(() => {
                /* flags are a nicety; the feed is already shown */
            });
        return () => controller.abort();
    }, [userId, hasInitial, initialStories]);

    useEffect(() => {
        if (!sentinel || loading || loadingMore || !hasMore || !cursor) return;
        const el = sentinel;
        // On desktop the centre column scrolls, not the window. Observing
        // against the viewport ignored the margin there, so the next page only
        // started loading once the reader had already hit the bottom. Only
        // when it really overflows: on mobile the column grows with its content
        // (its overflow-x makes it a nominal scroll container), and treating it
        // as the root there made every page look in view and load at once.
        const scroller = el.closest('main');
        const root = scroller && scroller.scrollHeight > scroller.clientHeight ? scroller : null;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loadingMore && cursor) {
                    fetchStories({ cursor, append: true });
                }
            },
            { root, rootMargin: '200px' },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [sentinel, cursor, fetchStories, hasMore, loading, loadingMore]);

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    // Negative feedback is optimistic: the card collapses into a notice with
    // Undo at once, and comes back if the server refuses.
    const handleFeedback = useCallback((story: StoryCardData, kind: FeedFeedbackKind) => {
        const authorKey = story.author?._id ? String(story.author._id) : undefined;
        const label = story.author?.username ? `@${story.author.username}` : 'this author';
        const undoLocal = () => {
            setDismissed((prev) => {
                const next = { ...prev };
                delete next[story._id];
                return next;
            });
            if (kind === 'mute_author' && authorKey) {
                setMutedAuthors((prev) => {
                    const next = new Set(prev);
                    next.delete(authorKey);
                    return next;
                });
            }
        };
        setDismissed((prev) => ({ ...prev, [story._id]: { kind, authorId: authorKey, label } }));
        if (kind === 'mute_author' && authorKey) setMutedAuthors((prev) => new Set(prev).add(authorKey));
        sendFeedback('POST', kind, story._id, authorKey).catch(undoLocal);
    }, []);

    const handleUndo = useCallback((storyId: string, dismissal: Dismissal) => {
        setDismissed((prev) => {
            const next = { ...prev };
            delete next[storyId];
            return next;
        });
        if (dismissal.kind === 'mute_author' && dismissal.authorId) {
            setMutedAuthors((prev) => {
                const next = new Set(prev);
                next.delete(dismissal.authorId!);
                return next;
            });
        }
        sendFeedback('DELETE', dismissal.kind, storyId, dismissal.authorId).catch(() => {
            // Still dismissed on the server: show it that way rather than lie.
            setDismissed((prev) => ({ ...prev, [storyId]: dismissal }));
            if (dismissal.kind === 'mute_author' && dismissal.authorId) {
                setMutedAuthors((prev) => new Set(prev).add(dismissal.authorId!));
            }
        });
    }, []);

    const feedbackEnabled = filter === 'foryou' && !!user;

    const titleCounts = useMemo(() => {
        return stories.reduce<Record<string, number>>((acc, s) => {
            const key = s.title.trim().toLowerCase();
            acc[key] = (acc[key] || 0) + 1;
            return acc;
        }, {});
    }, [stories]);

    const skeleton = (
        <div className="space-y-0">
            <StoryCardSkeleton count={3} />
        </div>
    );

    // A signed-in reader never sees the public list stand in for their feed:
    // skeleton until theirs arrives, on refresh and on navigation alike.
    if (viewerKey && loadedFor !== viewerKey && !error) {
        return skeleton;
    }

    const renderList = () => {
        if (loading && stories.length === 0) {
            return (
                <div className="space-y-0">
                    <StoryCardSkeleton count={3} />
                </div>
            );
        }

        if (error) {
            return (
                <div className="text-center py-12">
                    <p className="text-destructive">{error}</p>
                </div>
            );
        }

        if (stories.length === 0) {
            return (
                <div className="text-center py-12 px-6">
                    <p className="text-muted-foreground">
                        {filter === 'foryou'
                            ? 'Nothing to recommend yet. Like a few stories or follow some writers to tune your feed.'
                            : 'No stories found'}
                    </p>
                </div>
            );
        }

        return (
            <div className="space-y-0 relative pt-2">
                {stories.map((story, index) => {
                    const isDuplicate = titleCounts[story.title.trim().toLowerCase()] > 1;
                    const dateLabel = new Date(story.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                    });
                    const storyType = story.type;
                    const subtitle = isDuplicate
                        ? storyType === 'chapter'
                            ? `Published on ${dateLabel}`
                            : story.author?.username
                              ? `by @${story.author.username}`
                              : `by ${story.author?.displayName || 'Anonymous'}`
                        : undefined;
                    const key = `${story._id}-${storyType || 'story'}-${story.slug || ''}`;
                    const dismissal = dismissed[story._id];
                    const hiddenByMute =
                        !dismissal && !!story.author?._id && mutedAuthors.has(String(story.author._id));
                    return (
                        <Fragment key={key}>
                            {dismissal ? (
                                <div
                                    role="status"
                                    className="animate-rise px-4 sm:px-5 py-4 border-b border-border/60 flex items-center justify-between gap-3 text-sm text-muted-foreground"
                                >
                                    <span>
                                        {dismissal.kind === 'mute_author'
                                            ? `You won’t see stories by ${dismissal.label} in your feeds.`
                                            : 'Got it. You’ll see fewer stories like this.'}
                                    </span>
                                    <button
                                        className="shrink-0 font-semibold text-primary hover:underline"
                                        onClick={() => handleUndo(story._id, dismissal)}
                                    >
                                        Undo
                                    </button>
                                </div>
                            ) : (
                                !hiddenByMute && (
                                    <StoryCard
                                        story={story}
                                        index={index % limit}
                                        variant={variant}
                                        subtitle={subtitle}
                                        onFeedback={
                                            feedbackEnabled && String(story.author?._id) !== String(userId)
                                                ? handleFeedback
                                                : undefined
                                        }
                                    />
                                )
                            )}
                            {/* The sidebar holds Who to follow on large screens; below that it
                                is blended into the feed, as X does. */}
                            {feedbackEnabled && index === WHO_TO_FOLLOW_SLOT - 1 && (
                                <div className="lg:hidden border-b border-border/60 p-3">
                                    <WhoToFollow />
                                </div>
                            )}
                        </Fragment>
                    );
                })}
                {loading && stories.length > 0 && (
                    <div className="absolute inset-x-0 top-0 flex justify-center pointer-events-none">
                        <div className="mt-2 flex items-center gap-2 rounded-full bg-card/80 border border-border px-3 py-1 text-xs text-muted-foreground shadow-sm">
                            <span className="h-3 w-3 rounded-full border-2 border-muted-foreground/40 border-t-muted-foreground animate-spin" />
                            Loading
                        </div>
                    </div>
                )}
                {loadingMore && (
                    <div className="space-y-0">
                        <StoryCardSkeleton count={2} />
                    </div>
                )}
                {hasMore && <div ref={setSentinel} className="h-6" />}
                {filter === 'foryou' && !hasMore && !loading && !loadingMore && (
                    <div className="py-10 px-6 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-foreground">You’re all caught up</p>
                        <p className="text-xs text-muted-foreground">
                            New chapters land all the time. Check back soon, or keep exploring.
                        </p>
                        <Link
                            href="/explore"
                            className="inline-block pt-1 text-sm font-medium text-primary hover:underline"
                        >
                            Explore stories
                        </Link>
                    </div>
                )}
            </div>
        );
    };

    // Session check in flight: the public list for signed-out visitors (and
    // crawlers), a skeleton for signed-in ones; the pre-paint hint picks.
    // The list stays inside the same wrapper whether or not the check is
    // pending, so resolving it only drops a class instead of remounting every
    // card.
    const authPending = filter === 'foryou' && authLoading && !user;
    return (
        <>
            <div className={authPending ? 'auth-out' : undefined}>{renderList()}</div>
            {authPending && <div className="auth-in">{skeleton}</div>}
        </>
    );
}
