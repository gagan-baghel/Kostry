'use client';

import { Button } from '@/components/ui/button';
import { Bookmark, Flag, Heart, Share2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEngagement } from '@/hooks/useEngagement';
import { useReadTracking } from '@/hooks/useReadTracking';
import { useState } from 'react';
import { useReportDialog } from '@/components/reporting/ReportDialogProvider';

interface StoryActionsClientProps {
    storyId: string;
    title: string;
    initialLikeCount: number;
}

export function StoryActionsClient({
    storyId,
    title,
    initialLikeCount,
}: StoryActionsClientProps) {
    const [reporting, setReporting] = useState(false);
    const { openReportDialog } = useReportDialog();
    useReadTracking('story', storyId, true);

    const {
        liked,
        bookmarked,
        likeCount,
        handleLike,
        handleBookmark,
        handleShare,
    } = useEngagement({
        targetType: 'story',
        targetId: storyId,
        initialLikeCount,
    });

    const onShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title,
                    text: `Read "${title}" on Kostry`,
                    url: window.location.href,
                });
                return;
            } catch {
                // fall through to clipboard
            }
        }
        await handleShare();
    };

    const onReport = async () => {
        if (reporting) {
            return;
        }

        setReporting(true);
        try {
            await openReportDialog({
                subjectType: 'story',
                subjectId: storyId,
                label: 'story',
            });
        } finally {
            setReporting(false);
        }
    };

    return (
        <div className="flex gap-1 sm:gap-2 flex-shrink-0">
            <Button
                variant="ghost"
                size="icon"
                className={cn(
                    "rounded-full h-7 w-7 sm:h-9 sm:w-9 transition-colors",
                    liked ? "text-red-500 bg-red-500/10" : "text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                )}
                onClick={handleLike}
                aria-label={liked ? 'Unlike story' : 'Like story'}
            >
                <Heart className={cn("h-4 w-4 sm:h-5 sm:w-5", liked && "fill-current")} />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className={cn(
                    "rounded-full h-7 w-7 sm:h-9 sm:w-9 transition-colors",
                    bookmarked ? "text-amber-500 bg-amber-500/10" : "text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10"
                )}
                onClick={handleBookmark}
                aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
            >
                <Bookmark className={cn("h-4 w-4 sm:h-5 sm:w-5", bookmarked && "fill-current")} />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="rounded-full h-7 w-7 sm:h-9 sm:w-9 text-muted-foreground hover:text-primary hover:bg-primary/10"
                onClick={onShare}
                aria-label="Share story"
            >
                <Share2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="rounded-full h-7 w-7 sm:h-9 sm:w-9 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                onClick={onReport}
                aria-label="Report story"
                disabled={reporting}
            >
                <Flag className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
            <div className="sr-only">{likeCount}</div>
        </div>
    );
}
