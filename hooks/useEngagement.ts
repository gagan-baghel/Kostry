'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
    useLikeStore,
    useLikeState,
    useLikeActions,
    createTargetKey,
    type TargetKey
} from '@/lib/stores/useLikeStore';

/** Target type for engagement actions */
export type EngagementTarget = 'story' | 'chapter';

/** Props for the useEngagement hook */
export interface UseEngagementProps {
    targetType: EngagementTarget;
    targetId: string;
    /** Initial like count (for optimistic updates) */
    initialLikeCount?: number;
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

/** Debounce delay in milliseconds */
const DEBOUNCE_DELAY = 300;

/**
 * Centralized hook for engagement actions (like, bookmark, share)
 * 
 * Features:
 * - Zustand global state for cross-view synchronization
 * - 300ms debouncing to collapse rapid clicks
 * - Request locking to prevent race conditions
 * - Idempotent API calls (explicit set, not toggle)
 * - Backend reconciliation (server is always source of truth)
 */
export function useEngagement({
    targetType,
    targetId,
    initialLikeCount = 0,
}: UseEngagementProps): UseEngagementReturn {
    const router = useRouter();
    const { user, token } = useAuth();

    // Zustand state and actions
    const targetKey = createTargetKey(targetType, targetId);
    const likeState = useLikeState(targetType, targetId);
    const {
        initializeLike,
        optimisticLike,
        optimisticUnlike,
        syncFromBackend,
        isLocked,
        lock,
        unlock,
        rollback,
    } = useLikeActions();

    // Local state for bookmark (not using global store for now)
    const [bookmarked, setBookmarked] = useState(false);
    const [loading, setLoading] = useState(true);

    // Debounce state
    const debounceTimer = useRef<NodeJS.Timeout | null>(null);
    const pendingLikeState = useRef<boolean | null>(null);

    // Build the query param based on target type
    const targetParam = useMemo(() => {
        return targetType === 'story' ? `storyId=${targetId}` : `chapterId=${targetId}`;
    }, [targetType, targetId]);

    // Initialize like state from server on mount
    useEffect(() => {
        const initializeState = async () => {
            if (!targetId) {
                setLoading(false);
                return;
            }

            // Initialize from initialLikeCount if no cached state
            if (!likeState) {
                initializeLike(targetKey, false, initialLikeCount);
            }

            // Fetch current state from server if authenticated
            if (token) {
                try {
                    const response = await fetch(`/api/likes/check?${targetParam}`, {
                        headers: { Authorization: `Bearer ${token}` },
                    });
                    if (response.ok) {
                        const data = await response.json();
                        syncFromBackend(targetKey, data.liked, data.likeCount);
                    }
                } catch (error) {
                    console.error('Failed to check like status:', error);
                }
            }

            setLoading(false);
        };

        initializeState();
    }, [targetId, token, targetParam, targetKey, likeState, initializeLike, syncFromBackend, initialLikeCount]);

    // Check bookmark status on mount
    useEffect(() => {
        const checkBookmarkStatus = async () => {
            if (!targetId || !token) return;
            try {
                const response = await fetch(`/api/bookmarks/check?${targetParam}`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (response.ok) {
                    const data = await response.json();
                    setBookmarked(data.bookmarked);
                }
            } catch (error) {
                console.error('Failed to check bookmark status:', error);
            }
        };

        if (user && token) {
            checkBookmarkStatus();
        }
    }, [targetId, user, token, targetParam]);

    /**
     * Execute the debounced API call
     * Uses the idempotent PUT endpoint with explicit liked state
     */
    const executeLikeRequest = useCallback(async (targetLikedState: boolean) => {
        if (!token || isLocked(targetKey)) return;

        // Store previous state for rollback
        const previousState = likeState;

        lock(targetKey);

        try {
            const response = await fetch('/api/likes/set', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    targetType,
                    targetId,
                    liked: targetLikedState,
                }),
            });

            if (response.ok) {
                const data = await response.json();
                // Backend response ALWAYS overrides client state
                syncFromBackend(targetKey, data.liked, data.likeCount);
            } else {
                // Rollback on error
                if (previousState) {
                    rollback(targetKey, previousState.liked, previousState.likeCount);
                }
            }
        } catch (error) {
            console.error('Failed to set like:', error);
            // Rollback on error
            if (previousState) {
                rollback(targetKey, previousState.liked, previousState.likeCount);
            }
        } finally {
            unlock(targetKey);
            pendingLikeState.current = null;
        }
    }, [token, targetKey, targetType, targetId, likeState, isLocked, lock, unlock, syncFromBackend, rollback]);

    /**
     * Handle like action with debouncing
     * Rapid clicks are collapsed into single intent
     */
    const handleLike = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        // Redirect to login if not authenticated
        if (!user || !token) {
            router.push('/login');
            return;
        }

        // Prevent action if locked (request in-flight)
        if (isLocked(targetKey)) {
            return;
        }

        // Determine target state (toggle from current)
        const currentLiked = likeState?.liked ?? false;
        const targetLikedState = !currentLiked;

        // Optimistic update immediately
        if (targetLikedState) {
            optimisticLike(targetKey);
        } else {
            optimisticUnlike(targetKey);
        }

        // Track pending state for debounce
        pendingLikeState.current = targetLikedState;

        // Clear existing debounce timer
        if (debounceTimer.current) {
            clearTimeout(debounceTimer.current);
        }

        // Set new debounce timer
        debounceTimer.current = setTimeout(() => {
            if (pendingLikeState.current !== null) {
                executeLikeRequest(pendingLikeState.current);
            }
        }, DEBOUNCE_DELAY);
    }, [user, token, router, targetKey, likeState, isLocked, optimisticLike, optimisticUnlike, executeLikeRequest]);

    // Handle bookmark action
    const handleBookmark = useCallback(async (e?: React.MouseEvent) => {
        e?.stopPropagation();

        // Redirect to login if not authenticated
        if (!user || !token) {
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
                    Authorization: `Bearer ${token}`,
                },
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
    }, [user, token, router, bookmarked, targetType, targetId]);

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
            // Fallback to clipboard
            await navigator.clipboard.writeText(url);
        }
    }, []);

    // Cleanup debounce timer on unmount
    useEffect(() => {
        return () => {
            if (debounceTimer.current) {
                clearTimeout(debounceTimer.current);
            }
        };
    }, []);

    return {
        liked: likeState?.liked ?? false,
        bookmarked,
        likeCount: likeState?.likeCount ?? initialLikeCount,
        loading,
        handleLike,
        handleBookmark,
        handleShare,
    };
}
