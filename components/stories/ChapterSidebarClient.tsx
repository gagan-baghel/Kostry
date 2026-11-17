'use client';

import { useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useEngagement } from '@/hooks/useEngagement';
import { useReportDialog } from '@/components/reporting/ReportDialogProvider';
import { ChapterSidebar } from './ChapterSidebar';
import type { BranchSummary, ReaderChapter } from '@/lib/types';

interface ChapterSidebarClientProps {
    storyId: string;
    chapter: ReaderChapter;
    branches: BranchSummary[];
}

export function ChapterSidebarClient({ storyId, chapter, branches }: ChapterSidebarClientProps) {
    const { user } = useAuth();
    const { openReportDialog } = useReportDialog();

    const { liked, bookmarked, likeCount, likeBurst, bookmarkBurst, handleLike, handleBookmark, handleShare } =
        useEngagement({
            targetType: 'chapter',
            targetId: chapter._id,
            initialLikeCount: chapter.stats?.likes ?? 0,
            initialLiked: chapter.isLiked,
            initialBookmarked: chapter.isBookmarked,
        });

    const handleReport = useCallback(async () => {
        await openReportDialog({
            subjectType: 'chapter',
            subjectId: chapter._id,
            label: 'chapter',
        });
    }, [chapter._id, openReportDialog]);

    const chapterActions = useMemo(
        () => ({
            handleLike,
            handleBookmark,
            handleShare,
            handleReport,
        }),
        [handleBookmark, handleLike, handleReport, handleShare],
    );

    const chapterStats = useMemo(
        () => ({
            likes: likeCount,
            liked,
            bookmarked,
            likeBurst,
            bookmarkBurst,
        }),
        [bookmarkBurst, bookmarked, likeBurst, likeCount, liked],
    );

    return (
        <ChapterSidebar
            storyId={storyId}
            chapter={chapter}
            branches={branches}
            user={user}
            actions={chapterActions}
            stats={chapterStats}
        />
    );
}
