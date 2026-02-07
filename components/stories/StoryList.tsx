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
    variant?: 'feed' | 'profile' | 'bookmarks';
    initialStories?: Story[];
    initialCursor?: string | null;
    initialHasMore?: boolean;
}

export function StoryList({
    filter = 'trending',
    genre,
    authorId,
    search,
    variant = 'feed',
    initialStories,
    initialCursor,
    initialHasMore,
}: StoryListProps) {
    const { user } = useAuth();
    const [stories, setStories] = useState<Story[]>(() => initialStories || []);
    const [loading, setLoading] = useState(!initialStories);
    const [error, setError] = useState('');
    const [cursor, setCursor] = useState<string | null>(initialCursor || null);
    const [hasMore, setHasMore] = useState(
        typeof initialHasMore === 'boolean' ? initialHasMore : true
    );
    const [loadingMore, setLoadingMore] = useState(false);
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const didUseInitial = useRef(false);

    // PERFORMANCE: Memoize fetchStories to prevent recreation on every render
    const fetchStories = useCallback(async (opts?: { cursor?: string | null; append?: boolean; signal?: AbortSignal }) => {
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
            params.append('limit', '10');

            const response = await fetch(`/api/stories?${params.toString()}`, {
                credentials: 'include',
                signal: opts?.signal,
            });

            if (!response.ok) {
                throw new Error('Failed to fetch stories');
            }

            const data = await response.json();
            setStories(prev => isAppend ? [...prev, ...(data.stories || [])] : (data.stories || []));
            const next = data.pagination?.nextCursor || null;
            setCursor(next);
            setHasMore(Boolean(next));
        } catch (err: any) {
            if (err?.name === 'AbortError') {
                return;
            }
            setError(err.message);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [filter, genre, authorId, search, user]);

    useEffect(() => {
        if (!didUseInitial.current && initialStories) {
            didUseInitial.current = true;
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        fetchStories({ append: false, signal: controller.signal });
        return () => controller.abort();
    }, [fetchStories, initialStories]);

    useEffect(() => {
        if (!sentinelRef.current || loading || loadingMore || !hasMore) return;
        const el = sentinelRef.current;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loadingMore) {
                    fetchStories({ cursor, append: true });
                }
            },
            { rootMargin: '200px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [cursor, fetchStories, hasMore, loading, loadingMore]);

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
        <div className="space-y-3 relative">
            {stories.map((story, index) => {
                const isDuplicate = titleCounts[story.title.trim().toLowerCase()] > 1;
                const dateLabel = new Date(story.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                });
                const subtitle = isDuplicate
                    ? (story.type === 'chapter'
                        ? `Chaptered on ${dateLabel}`
                        : `by @${story.author?.username || 'unknown'}`)
                    : undefined;
                const key = `${story._id}-${story.type || 'story'}-${story.slug || ''}-${index}`;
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
