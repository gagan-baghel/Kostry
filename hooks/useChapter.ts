import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { withCsrf } from '@/lib/utils/csrf';
import { useReadTracking } from './useReadTracking';
import type { Chapter } from '@/lib/types';

export function useChapter(storyId: string, chapterId: string) {
    const { user } = useAuth();
    const [chapter, setChapter] = useState<Chapter | null>(null);
    const [branches, setBranches] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(true);
    const [liked, setLiked] = useState(false);
    const [bookmarked, setBookmarked] = useState(false);
    const [fontSize, setFontSize] = useState('text-lg');

    // Track chapter read
    useReadTracking('chapter', chapter?._id || null, !loading && !!chapter);

    // PERFORMANCE: Fetch chapter data first to render quickly
    const fetchAllData = useCallback(async () => {
        try {
            const chapterResult = await fetch(`/api/chapters/${chapterId}`);
            if (chapterResult.ok) {
                const data = await chapterResult.json();
                setChapter(data.chapter);
                setBranches(data.children || []);
            }
            setLoading(false);
        } catch (error) {
            console.error('Failed to fetch chapter data:', error);
            setLoading(false);
        } finally {
            // Loading already cleared after core data
        }
    }, [chapterId]);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    // Fetch engagement once we have the real chapter ID
    useEffect(() => {
        if (!user || !chapter?._id) return;
        Promise.all([
            fetch(`/api/likes/check?chapterId=${chapter._id}`, {
                credentials: 'include'
            }),
            fetch(`/api/bookmarks/check?chapterId=${chapter._id}`, {
                credentials: 'include'
            })
        ]).then(async ([likeRes, bookmarkRes]) => {
            if (likeRes.ok) {
                const data = await likeRes.json();
                setLiked(data.liked);
            }
            if (bookmarkRes.ok) {
                const data = await bookmarkRes.json();
                setBookmarked(data.bookmarked);
            }
        }).catch(() => {
            // Non-blocking: ignore engagement fetch errors
        });
    }, [user, chapter?._id]);

    // PERFORMANCE: Memoize handleLike to prevent recreation on every render
    const handleLike = useCallback(async () => {
        if (!user) return; // Should show login modal
        if (!chapter) return;

        // Optimistic update
        const previousLiked = liked;
        const previousLikesCount = chapter.stats?.likes || 0;

        setLiked(!previousLiked);
        setChapter(prev => prev ? {
            ...prev,
            stats: {
                ...prev.stats,
                likes: Math.max(0, previousLiked ? prev.stats.likes - 1 : prev.stats.likes + 1)
            }
        } : null);

        try {
            const response = await fetch('/api/likes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify({ chapterId: chapter._id }),
            });

            if (!response.ok) {
                throw new Error('Action failed');
            }

            const data = await response.json();
            setLiked(data.liked);
            // PERFORMANCE: Removed redundant fetchChapter() call - optimistic update is sufficient
        } catch (error) {
            console.error('Failed to toggle like:', error);
            setLiked(previousLiked);
            setChapter(prev => prev ? {
                ...prev,
                stats: {
                    ...prev.stats,
                    likes: previousLikesCount
                }
            } : null);
        }
    }, [user, chapter, liked]);

    // PERFORMANCE: Memoize handleBookmark to prevent recreation on every render
    const handleBookmark = useCallback(async () => {
        if (!user || !chapter) return;
        try {
            const response = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify({ chapterId: chapter._id }),
            });
            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to bookmark chapter:', error);
        }
    }, [user, chapter]);

    // PERFORMANCE: Memoize handleShare to prevent recreation on every render
    const handleShare = useCallback(async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: chapter?.title,
                    text: `Read "${chapter?.title}" on Kostry`,
                    url: window.location.href,
                });
            } catch (err) {
                console.error('Share failed:', err);
            }
        } else {
            navigator.clipboard.writeText(window.location.href);
        }
    }, [chapter?.title]);

    // PERFORMANCE: Memoize actions object to prevent recreation on every render
    const actions = useMemo(() => ({
        handleLike,
        handleBookmark,
        handleShare
    }), [handleLike, handleBookmark, handleShare]);

    return {
        chapter,
        branches,
        loading,
        liked,
        bookmarked,
        fontSize,
        setFontSize,
        actions
    };
}
