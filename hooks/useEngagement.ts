'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import { withCsrf } from '@/lib/utils/csrf';

/** Target type for engagement actions */
export type EngagementTarget = 'story' | 'chapter';

/** Props for the useEngagement hook */
/** Props for the useEngagement hook */
export interface UseEngagementProps {
    targetType: EngagementTarget;
    targetId: string;
    /** Initial like count (for optimistic updates) */
    initialLikeCount?: number;
    initialLiked?: boolean;
    initialBookmarked?: boolean;
}

/** Return type for the useEngagement hook */
export interface UseEngagementReturn {
    liked: boolean;
    bookmarked: boolean;
    likeCount: number;
    loading: boolean;
    handleLike: (e?: React.MouseEvent) => Promise<void>;
    handleBookmark: (e?: React.MouseEvent) => Promise<void>;
    handleShare: (e?: React.MouseEvent) => Promise<void>;
}

/**
 * Centralized hook for engagement actions (like, bookmark, share)
 * Supports both story and chapter targets with optimistic updates and rollback
 */
export function useEngagement(props: UseEngagementProps & { skipInitialFetch?: boolean }): UseEngagementReturn {
    const {
        targetType,
        targetId,
        initialLikeCount = 0,
        skipInitialFetch = false,
    } = props;
    const initialLiked = props.initialLiked ?? false;
    const initialBookmarked = props.initialBookmarked ?? false;
    const hasEngagementData = props.initialLiked !== undefined && props.initialBookmarked !== undefined;
    const router = useRouter();
    const { user } = useAuth();

    const [liked, setLiked] = useState(initialLiked);
    const [bookmarked, setBookmarked] = useState(initialBookmarked);
    const [likeCount, setLikeCount] = useState(initialLikeCount);
    const [loading, setLoading] = useState(!skipInitialFetch);

    // Build the query param based on target type
    const targetParam = useMemo(() => {
        return targetType === 'story' ? `storyId=${targetId}` : `chapterId=${targetId}`;
    }, [targetType, targetId]);

    // Check like status on mount
    const checkLikeStatus = useCallback(async () => {
        if (!targetId || !user) return;
        try {
            const response = await fetch(`/api/likes/check?${targetParam}`, {
                credentials: 'include',
            });
            if (response.ok) {
                const data = await response.json();
                setLiked(data.liked);
            }
        } catch (error) {
            console.error('Failed to check like status:', error);
        }
    }, [targetId, user, targetParam]);

    // Check bookmark status on mount
    const checkBookmarkStatus = useCallback(async () => {
        if (!targetId || !user) return;
        try {
            const response = await fetch(`/api/bookmarks/check?${targetParam}`, {
                credentials: 'include',
            });
            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to check bookmark status:', error);
        }
    }, [targetId, user, targetParam]);

    // Fetch initial status only if not skipped
    // PERFORMANCE FIX: Skip fetch when engagement data is provided from API
    // This prevents N+1 queries on feed rendering where /api/stories already provides
    // isLiked and isBookmarked for all stories in a single batched request.
    useEffect(() => {
        const fetchStatus = async () => {
            // Skip fetch if:
            // 1. skipInitialFetch is explicitly true, OR
            // 2. Both initial engagement values are defined (including false)
            //    This means the data came from /api/stories batch response
            const shouldSkip = skipInitialFetch || hasEngagementData;

            if (!shouldSkip && targetId && user) {
                setLoading(true);
                await Promise.all([checkLikeStatus(), checkBookmarkStatus()]);
                setLoading(false);
            } else {
                // If skipping fetch, set loading to false immediately
                setLoading(false);
            }
        };
        fetchStatus();
    }, [targetId, user, skipInitialFetch, hasEngagementData]);

    // Update state when initial values change
    useEffect(() => {
        setLikeCount(initialLikeCount);
    }, [initialLikeCount]);

    useEffect(() => {
        setLiked(initialLiked);
    }, [initialLiked]);

    useEffect(() => {
        setBookmarked(initialBookmarked);
    }, [initialBookmarked]);

    // Handle like action with optimistic update
    const handleLike = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        // Redirect to login if not authenticated
        if (!user) {
            router.push('/login');
            return;
        }

        // Optimistic update
        const previousLiked = liked;
        const previousCount = likeCount;

        setLiked(!previousLiked);
        setLikeCount(Math.max(0, previousLiked ? likeCount - 1 : likeCount + 1));

        try {
            const body = targetType === 'story'
                ? { storyId: targetId }
                : { chapterId: targetId };

            const response = await fetch('/api/likes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify(body),
            });

            if (response.ok) {
                const data = await response.json();
                setLiked(data.liked);
                // Don't update likeCount from response to avoid UI jitter
            } else {
                // Rollback on error
                setLiked(previousLiked);
                setLikeCount(previousCount);
            }
        } catch (error) {
            console.error('Failed to toggle like:', error);
            // Rollback on error
            setLiked(previousLiked);
            setLikeCount(previousCount);
        }
    }, [user, router, liked, likeCount, targetType, targetId]);

    // Handle bookmark action
    const handleBookmark = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        // Redirect to login if not authenticated
        if (!user) {
            router.push('/login');
            return;
        }

        // Optimistic update
        const previousBookmarked = bookmarked;
        setBookmarked(!previousBookmarked);

        try {
            const body = targetType === 'story'
                ? { storyId: targetId }
                : { chapterId: targetId };

            const response = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify(body),
            });

            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            } else {
                // Rollback on error
                setBookmarked(previousBookmarked);
            }
        } catch (error) {
            console.error('Failed to toggle bookmark:', error);
            // Rollback on error
            setBookmarked(previousBookmarked);
        }
    }, [user, router, bookmarked, targetType, targetId]);

    // Handle share action
    const handleShare = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        const url = window.location.href;

        if (navigator.share) {
            try {
                await navigator.share({
                    title: document.title,
                    url: url,
                });
            } catch (err) {
                // User cancelled or share failed - not an error
                if ((err as Error).name !== 'AbortError') {
                    console.error('Share failed:', err);
                }
            }
        } else {
            // Fallback to clipboard with proper error handling
            try {
                await navigator.clipboard.writeText(url);
                // Could show a toast notification here
            } catch {
                // Clipboard API failed (likely on mobile without HTTPS)
                // Fallback: create a temporary input and copy
                const input = document.createElement('input');
                input.value = url;
                input.style.position = 'fixed';
                input.style.opacity = '0';
                document.body.appendChild(input);
                input.select();
                document.execCommand('copy');
                document.body.removeChild(input);
            }
        }
    }, []);

    return {
        liked,
        bookmarked,
        likeCount,
        loading,
        handleLike,
        handleBookmark,
        handleShare,
    };
}
