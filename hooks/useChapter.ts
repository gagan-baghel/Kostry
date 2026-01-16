import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useReadTracking } from './useReadTracking';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug: string;
    content: string;
    author: {
        username: string;
        displayName: string;
        avatar?: string;
    };
    branchType: 'canonical' | 'fanfiction';
    stats: {
        likes: number;
        comments: number;
        reads: number;
    };
    createdAt: string;
    parentChapter?: {
        _id: string;
        title: string;
        slug: string;
        chapterNumber: string;
    };
}

export function useChapter(storyId: string, chapterId: string) {
    const { user, token } = useAuth();
    const [chapter, setChapter] = useState<Chapter | null>(null);
    const [branches, setBranches] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(true);
    const [liked, setLiked] = useState(false);
    const [bookmarked, setBookmarked] = useState(false);
    const [fontSize, setFontSize] = useState('text-lg');

    // Track chapter read
    useReadTracking('chapter', chapter?._id || null, !loading && !!chapter);

    // PERFORMANCE: Memoize fetchChapter to prevent recreation on every render
    const fetchChapter = useCallback(async () => {
        try {
            const response = await fetch(`/api/chapters/${chapterId}`);
            if (response.ok) {
                const data = await response.json();
                setChapter(data.chapter);
                setBranches(data.children || []);
            }
        } catch (error) {
            console.error('Failed to fetch chapter:', error);
        } finally {
            setLoading(false);
        }
    }, [chapterId]);

    useEffect(() => {
        fetchChapter();
    }, [fetchChapter]);

    // PERFORMANCE: Memoize checkLikeStatus to prevent recreation on every render
    const checkLikeStatus = useCallback(async () => {
        if (!chapter?._id || !token) return;
        try {
            const response = await fetch(`/api/likes/check?chapterId=${chapter._id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (response.ok) {
                const data = await response.json();
                setLiked(data.liked);
            }
        } catch (error) {
            console.error('Failed to check like status:', error);
        }
    }, [chapter?._id, token]);

    // PERFORMANCE: Memoize checkBookmarkStatus to prevent recreation on every render
    const checkBookmarkStatus = useCallback(async () => {
        if (!chapter?._id || !token) return;
        try {
            const response = await fetch(`/api/bookmarks/check?chapterId=${chapter._id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to check bookmark status:', error);
        }
    }, [chapter?._id, token]);

    useEffect(() => {
        if (chapter?._id && user && token) {
            checkBookmarkStatus();
            checkLikeStatus();
        }
    }, [chapter?._id, user, token, checkBookmarkStatus, checkLikeStatus]);

    // PERFORMANCE: Memoize handleLike to prevent recreation on every render
    const handleLike = useCallback(async () => {
        if (!token) return; // Should show login modal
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
                    Authorization: `Bearer ${token}`,
                },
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
    }, [token, chapter, liked]);

    // PERFORMANCE: Memoize handleBookmark to prevent recreation on every render
    const handleBookmark = useCallback(async () => {
        if (!token || !chapter) return;
        try {
            const response = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ chapterId: chapter._id }),
            });
            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to bookmark chapter:', error);
        }
    }, [token, chapter]);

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
