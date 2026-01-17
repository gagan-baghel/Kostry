import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useReadTracking } from './useReadTracking';
import { useEngagement } from './useEngagement';
import type { Chapter } from '@/lib/types';

/**
 * Hook for chapter data and engagement actions
 * 
 * Delegates like/bookmark/share to useEngagement which uses 
 * Zustand global state for cross-view synchronization
 */
export function useChapter(storyId: string, chapterId: string) {
    const { user, token } = useAuth();
    const [chapter, setChapter] = useState<Chapter | null>(null);
    const [branches, setBranches] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(true);
    const [fontSize, setFontSize] = useState('text-lg');

    // Track chapter read
    useReadTracking('chapter', chapter?._id || null, !loading && !!chapter);

    // Use centralized engagement hook for like/bookmark/share
    // This uses Zustand global state and handles debouncing
    const engagement = useEngagement({
        targetType: 'chapter',
        targetId: chapter?._id || '',
        initialLikeCount: chapter?.stats?.likes || 0,
    });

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

    // PERFORMANCE: Memoize actions object to prevent recreation on every render
    const actions = useMemo(() => ({
        handleLike: engagement.handleLike,
        handleBookmark: engagement.handleBookmark,
        handleShare: engagement.handleShare
    }), [engagement.handleLike, engagement.handleBookmark, engagement.handleShare]);

    return {
        chapter,
        branches,
        loading,
        liked: engagement.liked,
        bookmarked: engagement.bookmarked,
        likeCount: engagement.likeCount,
        fontSize,
        setFontSize,
        actions
    };
}
