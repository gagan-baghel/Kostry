'use client';

import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useEngagement } from '@/hooks/useEngagement';
import { useDwellTracking, useReadTracking } from '@/hooks/useReadTracking';
import { ChapterContent } from './ChapterContent';
import { useReportDialog } from '@/components/reporting/ReportDialogProvider';
import type { BranchSummary, ReaderChapter } from '@/lib/types';

interface ChapterContentClientProps {
    chapter: ReaderChapter;
    branches: BranchSummary[];
    storySlug: string;
}

export function ChapterContentClient({ chapter, branches, storySlug }: ChapterContentClientProps) {
    const { user } = useAuth();
    const { openReportDialog } = useReportDialog();
    const fontSize = 'text-lg';
    const [readCount, setReadCount] = useState(chapter?.stats?.reads ?? 0);

    const handleTracked = useCallback((reads: unknown) => {
        if (typeof reads === 'number') {
            setReadCount(reads);
        }
    }, []);

    useReadTracking('chapter', chapter?._id || null, !!chapter && !chapter?.isArchived, handleTracked);
    useDwellTracking(
        chapter?._id || null,
        !!user && !!chapter && !chapter.isArchived && chapter.branchType !== 'pending',
    );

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

    const chapterStats = useMemo(
        () => ({
            likes: likeCount,
            comments: chapter.stats?.comments || 0,
            reads: chapter.stats?.reads || 0,
            liked,
            bookmarked,
            likeBurst,
            bookmarkBurst,
        }),
        [bookmarkBurst, bookmarked, chapter.stats?.comments, chapter.stats?.reads, likeBurst, likeCount, liked],
    );

    const chapterActions = useMemo(
        () => ({
            handleLike,
            handleBookmark,
            handleShare,
            handleReport,
        }),
        [handleBookmark, handleLike, handleReport, handleShare],
    );

    return (
        <ChapterContent
            chapter={chapter}
            fontSize={fontSize}
            storySlug={storySlug}
            readCount={readCount}
            branches={branches}
            user={user}
            stats={chapterStats}
            actions={chapterActions}
        />
    );
}
