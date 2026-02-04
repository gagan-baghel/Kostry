'use client';

import { useAuth } from '@/lib/contexts/AuthContext';
import { useEngagement } from '@/hooks/useEngagement';
import { ChapterSidebar } from './ChapterSidebar';

interface ChapterSidebarClientProps {
    storyId: string;
    chapter: any;
    branches: any[];
}

export function ChapterSidebarClient({
    storyId,
    chapter,
    branches,
}: ChapterSidebarClientProps) {
    const { user } = useAuth();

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
        <ChapterSidebar
            storyId={storyId}
            chapter={chapter}
            branches={branches}
            user={user}
            actions={{
                handleLike,
                handleBookmark,
                handleShare,
            }}
            stats={{
                likes: likeCount,
                liked,
                bookmarked,
            }}
        />
    );
}
