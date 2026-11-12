'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import { toast } from '@/lib/client/toast';

/** Target type for engagement actions */
export type EngagementTarget = 'story' | 'chapter';

/** Props for the useEngagement hook */
export interface UseEngagementProps {
    targetType: EngagementTarget;
    targetId: string;
    /** Initial like count (for optimistic updates) */
    initialLikeCount?: number;
    initialLiked?: boolean;
    initialBookmarked?: boolean;
    /** What Share shares. Defaults to the current page, which is wrong for a card in a feed. */
    shareUrl?: string;
    shareTitle?: string;
}

/** Return type for the useEngagement hook */
export interface UseEngagementReturn {
    liked: boolean;
    bookmarked: boolean;
    likeCount: number;
    /** Bumped each time the reader likes / bookmarks (never on load), to replay the celebration. */
    likeBurst: number;
    bookmarkBurst: number;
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
        shareUrl,
        shareTitle,
    } = props;
    const initialLiked = props.initialLiked ?? false;
    const initialBookmarked = props.initialBookmarked ?? false;
    const hasEngagementData = props.initialLiked !== undefined && props.initialBookmarked !== undefined;
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();

    const [likedOverride, setLikedOverride] = useState<boolean | null>(null);
    const [bookmarkedOverride, setBookmarkedOverride] = useState<boolean | null>(null);
    const [likeCountOverride, setLikeCountOverride] = useState<number | null>(null);
    const [likeBurst, setLikeBurst] = useState(0);
    const [bookmarkBurst, setBookmarkBurst] = useState(0);
    const [loading, setLoading] = useState(!skipInitialFetch);
    const liked = likedOverride ?? initialLiked;
    const bookmarked = bookmarkedOverride ?? initialBookmarked;
    const likeCount = likeCountOverride ?? initialLikeCount;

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
                setLikedOverride(data.liked);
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
                setBookmarkedOverride(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to check bookmark status:', error);
        }
    }, [targetId, user, targetParam]);

    // Fetch initial status only if not skipped
    // Skipped when the caller already has the flags: feeds get isLiked and
    // isBookmarked for a whole page in one batch (/api/stories, /api/feed or
    // /api/engagement/flags), so cards never check one by one.
    useEffect(() => {
        const fetchStatus = async () => {
            // Skip fetch if:
            // 1. skipInitialFetch is explicitly true, OR
            // 2. Both initial engagement values are defined (including false)
            //    This means the data came from a batched feed response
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
    }, [checkBookmarkStatus, checkLikeStatus, hasEngagementData, skipInitialFetch, targetId, user]);

    // Reset local optimistic overrides when switching targets.
    useEffect(() => {
        setLikedOverride(null);
        setBookmarkedOverride(null);
        setLikeCountOverride(null);
    }, [targetId, targetType, user?._id]);

    // Handle like action with optimistic update
    const handleLike = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        // Only bounce to login once auth state has actually resolved. While it is
        // still loading, fall through and let the server authorize via the session
        // cookie — otherwise a fast click on page load redirects an authenticated
        // user to /login and silently drops the like (a race on mount).
        if (!user && !authLoading) {
            router.push('/login');
            return;
        }

        // Optimistic update
        const previousLiked = liked;
        const previousCount = likeCount;

        setLikedOverride(!previousLiked);
        setLikeCountOverride(Math.max(0, previousLiked ? likeCount - 1 : likeCount + 1));
        if (!previousLiked) setLikeBurst((n) => n + 1);

        try {
            const body = targetType === 'story'
                ? { storyId: targetId }
                : { chapterId: targetId };

            const response = await fetch('/api/likes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({ ...body, liked: !previousLiked }),
            });

            if (response.ok) {
                const data = await response.json();
                setLikedOverride(data.liked);
                // Don't update likeCount from response to avoid UI jitter
            } else {
                // Rollback on error
                setLikedOverride(previousLiked);
                setLikeCountOverride(previousCount);
                // The cookie wasn't a valid session after all — send them to login.
                if (response.status === 401) {
                    router.push('/login');
                }
            }
        } catch (error) {
            console.error('Failed to toggle like:', error);
            // Rollback on error
            setLikedOverride(previousLiked);
            setLikeCountOverride(previousCount);
        }
    }, [user, authLoading, router, liked, likeCount, targetType, targetId]);

    // Handle bookmark action
    const handleBookmark = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        // See handleLike: defer the login redirect until auth has resolved so a
        // fast click on mount isn't misread as an anonymous action.
        if (!user && !authLoading) {
            router.push('/login');
            return;
        }

        // Optimistic update
        const previousBookmarked = bookmarked;
        setBookmarkedOverride(!previousBookmarked);
        if (!previousBookmarked) setBookmarkBurst((n) => n + 1);

        try {
            const body = targetType === 'story'
                ? { storyId: targetId }
                : { chapterId: targetId };

            const response = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                // The desired state, not a toggle, so a retry can't flip it back.
                body: JSON.stringify({ ...body, bookmarked: !previousBookmarked }),
            });

            if (response.ok) {
                const data = await response.json();
                setBookmarkedOverride(data.bookmarked);
            } else {
                // Rollback on error
                setBookmarkedOverride(previousBookmarked);
                if (response.status === 401) {
                    router.push('/login');
                }
            }
        } catch (error) {
            console.error('Failed to toggle bookmark:', error);
            // Rollback on error
            setBookmarkedOverride(previousBookmarked);
        }
    }, [user, authLoading, router, bookmarked, targetType, targetId]);

    // Handle share action
    const handleShare = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        const url = shareUrl ? new URL(shareUrl, window.location.origin).href : window.location.href;

        if (navigator.share) {
            try {
                await navigator.share({
                    title: shareTitle || document.title,
                    ...(shareTitle ? { text: `Read "${shareTitle}" on Kostry` } : {}),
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
            // Copying is silent; without this the button looks broken on desktop.
            toast('Link copied');
        }
    }, [shareUrl, shareTitle]);

    return {
        liked,
        bookmarked,
        likeCount,
        likeBurst,
        bookmarkBurst,
        loading,
        handleLike,
        handleBookmark,
        handleShare,
    };
}
