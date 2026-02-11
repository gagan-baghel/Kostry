'use client';

import { useState, useCallback } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useEngagement } from '@/hooks/useEngagement';
import { useReadTracking } from '@/hooks/useReadTracking';
import { ChapterContent } from './ChapterContent';

interface ChapterContentClientProps {
    chapter: any;
    branches: any[];
    storySlug: string;
}

export function ChapterContentClient({
    chapter,
    branches,
    storySlug,
}: ChapterContentClientProps) {
    const { user } = useAuth();
    const [fontSize] = useState('text-lg');
    const [readCount, setReadCount] = useState(chapter?.stats?.reads ?? 0);

    const handleTracked = useCallback((reads: unknown) => {
        if (typeof reads === 'number') {
            setReadCount(reads);
        }
    }, []);

    useReadTracking('chapter', chapter?._id || null, !!chapter && !chapter?.isArchived, handleTracked);

    const {
        liked,
        bookmarked,
        likeCount,
        handleLike,
        handleBookmark,
        handleShare,
    } = useEngagement({
        targetType: 'chapter',
        targetId: chapter._id,
        initialLikeCount: chapter.stats?.likes ?? 0,
        initialLiked: chapter.isLiked,
        initialBookmarked: chapter.isBookmarked,
    });

    return (
        <ChapterContent
            chapter={chapter}
            fontSize={fontSize}
            storySlug={storySlug}
            readCount={readCount}
            branches={branches}
            user={user}
            stats={{
                likes: likeCount,
                comments: chapter.stats?.comments || 0,
                reads: chapter.stats?.reads || 0,
                liked,
                bookmarked
            }}
            actions={{
                handleLike,
                handleBookmark,
                handleShare,
            }}
        />
    );
}
