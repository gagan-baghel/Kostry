'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { StoryCard } from './StoryCard';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { useAuth } from '@/lib/contexts/AuthContext';

import { Story } from '@/lib/types';

interface StoryListProps {
    filter?: 'trending' | 'new' | 'popular' | 'following';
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
    variant = 'feed'
}: StoryListProps) {
    const hasInitial = Array.isArray(initialStories) && initialStories.length > 0;
    const [stories, setStories] = useState<Story[]>(initialStories || []);
    const [loading, setLoading] = useState(!hasInitial);
    const [error, setError] = useState('');
    const [cursor, setCursor] = useState<string | null>(initialCursor || null);
    const [hasMore, setHasMore] = useState(initialCursor ? true : false);
    const [loadingMore, setLoadingMore] = useState(false);
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const requestSeqRef = useRef(0);
    const skippedInitialFetchRef = useRef(false);

    // PERFORMANCE: Memoize fetchStories to prevent recreation on every render
    const fetchStories = useCallback(async (opts?: { cursor?: string | null; append?: boolean }) => {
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

            if (filter) params.append('sort', filter);
            if (genre) params.append('genre', genre);
            if (authorId) params.append('author', authorId);
            if (search) params.append('search', search);
            if (opts?.cursor) params.append('cursor', opts.cursor);
            params.append('limit', String(limit));

            const response = await fetch(`/api/stories?${params.toString()}`, {
                credentials: 'include',
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error('Failed to fetch stories');
            }

            const data = await response.json();
            const incoming = data.stories || [];
            setStories(prev => {
                const merged = isAppend ? [...prev, ...incoming] : incoming;
                const seen = new Set<string>();
                return merged.filter((story: Story) => {
                    const id = story?._id?.toString?.() || story?._id;
                    if (!id || seen.has(id)) return false;
                    seen.add(id);
                    return true;
                });
            });
            const next = data.pagination?.nextCursor || null;
            setCursor(next);
            setHasMore(Boolean(next));
        } catch (err: any) {
            if (err?.name === 'AbortError') return;
            setError(err.message);
        } finally {
            if (requestSeq === requestSeqRef.current) {
                setLoading(false);
                setLoadingMore(false);
            }
        }
    }, [filter, genre, authorId, search, limit]);

    useEffect(() => {
        if (hasInitial && !skippedInitialFetchRef.current) {
            skippedInitialFetchRef.current = true;
            return;
        }
        fetchStories({ append: false });
    }, [fetchStories, hasInitial]);

    // Server-rendered first pages come from a cache shared by every visitor, so
    // they carry no personal like/bookmark state. Fill it in with one batched
    // request once we know who is looking. Later pages come from /api/stories,
    // which already includes it.
    const { user } = useAuth();
    const userId = user?._id;
    useEffect(() => {
        if (!userId || !hasInitial || !initialStories) return;
        const ids = initialStories.map((s) => s._id).join(',');
        const controller = new AbortController();
        fetch(`/api/engagement/flags?type=story&ids=${ids}`, { credentials: 'include', signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then((flags: { liked: string[]; bookmarked: string[] } | null) => {
                if (!flags) return;
                const liked = new Set(flags.liked);
                const bookmarked = new Set(flags.bookmarked);
                setStories((prev) => prev.map((s) => (
                    initialStories.some((i) => i._id === s._id)
                        ? { ...s, isLiked: liked.has(s._id), isBookmarked: bookmarked.has(s._id) }
                        : s
                )));
            })
            .catch(() => { /* flags are a nicety; the feed is already shown */ });
        return () => controller.abort();
    }, [userId, hasInitial, initialStories]);

    useEffect(() => {
        if (!sentinelRef.current || loading || loadingMore || !hasMore || !cursor) return;
        const el = sentinelRef.current;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loadingMore && cursor) {
                    fetchStories({ cursor, append: true });
                }
            },
            { rootMargin: '200px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [cursor, fetchStories, hasMore, loading, loadingMore]);

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    const titleCounts = useMemo(() => {
        return stories.reduce<Record<string, number>>((acc, s) => {
            const key = s.title.trim().toLowerCase();
            acc[key] = (acc[key] || 0) + 1;
            return acc;
        }, {});
    }, [stories]);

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
            <div className="text-center py-12">
                <p className="text-muted-foreground">No stories found</p>
            </div>
        );
    }

    return (
        <div className="space-y-0 relative pt-2">
            {stories.map((story) => {
                const isDuplicate = titleCounts[story.title.trim().toLowerCase()] > 1;
                const dateLabel = new Date(story.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                });
                const storyType = (story as any).type;
                const subtitle = isDuplicate
                    ? (storyType === 'chapter'
                        ? `Published on ${dateLabel}`
                        : story.author?.username
                            ? `by @${story.author.username}`
                            : `by ${story.author?.displayName || 'Anonymous'}`)
                    : undefined;
                const key = `${story._id}-${storyType || 'story'}-${story.slug || ''}`;
                return (
                    <StoryCard key={key} story={story} variant={variant} subtitle={subtitle} />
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
            {hasMore && (
                <div ref={sentinelRef} className="h-6" />
            )}
        </div>
    );
}
