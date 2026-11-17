'use client';

import {
    GitBranch,
    Heart,
    Eye,
    Bookmark,
    Share2,
    Flag,
    MoreHorizontal,
    EyeOff,
    VolumeX,
    BookOpen,
    Users,
    Sparkles,
    Flame,
    Feather,
    TrendingUp,
    PenLine,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import React, { useCallback, useMemo } from 'react';
import { useEngagement } from '@/hooks/useEngagement';
import { Burst, RollingNumber } from '@/components/motion/client';
import type { FeedReason, StoryCardProps } from '@/lib/types';
import { useReportDialog } from '@/components/reporting/ReportDialogProvider';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const REASON_ICONS: Record<FeedReason['kind'], typeof Heart> = {
    continue: BookOpen,
    branched_by_follow: GitBranch,
    liked_by_follow: Heart,
    similar_readers: Users,
    interest: Sparkles,
    rising: Flame,
    new_voice: Feather,
    trending: TrendingUp,
    own: PenLine,
};

// PERFORMANCE: Wrap in React.memo to prevent re-renders when props haven't changed
// This is critical for list performance - prevents all cards from re-rendering when one changes
const StoryCardComponent = ({ story, variant = 'feed', subtitle, onFeedback, index = 0 }: StoryCardProps) => {
    const router = useRouter();
    const { openReportDialog } = useReportDialog();
    const authorName = story.author?.displayName || story.author?.username || 'Anonymous';
    const authorUsername =
        typeof story.author?.username === 'string' && story.author.username.trim() ? story.author.username : null;

    // Use centralized engagement hook
    // Feeds supply isLiked/isBookmarked for the whole page in one batch
    // (/api/stories, /api/feed or /api/engagement/flags). Passed as initial
    // values, they make the hook skip its own per-card check.
    const targetType = story.type === 'chapter' ? 'chapter' : 'story';
    const { liked, bookmarked, likeCount, likeBurst, bookmarkBurst, handleLike, handleBookmark, handleShare } =
        useEngagement({
            targetType,
            targetId: story._id,
            initialLikeCount: story.stats?.totalLikes ?? 0,
            initialLiked: story.isLiked ?? false,
            initialBookmarked: story.isBookmarked ?? false,
            // The card's own page, not the feed it happens to be listed in.
            shareUrl: `/stories/${story.slug || story._id}`,
            shareTitle: story.title,
        });

    const dateLabel = useMemo(
        () =>
            new Date(story.createdAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
            }),
        [story.createdAt],
    );

    // PERFORMANCE: Memoize handleCardClick to prevent recreation on every render
    const handleCardClick = useCallback(() => {
        router.push(`/stories/${story.slug || story._id}`);
    }, [router, story.slug, story._id]);

    const handleReport = useCallback(
        async (e?: React.MouseEvent) => {
            if (e) e.stopPropagation();
            await openReportDialog({
                subjectType: story.type === 'chapter' ? 'chapter' : 'story',
                subjectId: story._id,
                label: story.type === 'chapter' ? 'chapter' : 'story',
            });
        },
        [openReportDialog, story.type, story._id],
    );

    const ReasonIcon = story.reason ? REASON_ICONS[story.reason.kind] : null;

    const showLike = variant === 'profile' || variant === 'bookmarks';
    const showShare = variant === 'profile' || variant === 'bookmarks';
    const showBookmark = true;
    const showBranchCount = true;
    const showReads = true;

    return (
        <div
            className={cn(
                'stagger-item group relative cursor-pointer px-4 sm:px-5 py-2 sm:py-2.5 border-b border-border/60 hover:bg-card/40 transition-colors duration-300 cv-auto min-h-[142px] sm:min-h-[162px]',
                // A branch line grows along the left edge of the card you're on.
                'before:absolute before:left-0 before:inset-y-4 before:w-[2px] before:rounded-full before:bg-primary before:scale-y-0 before:transition-[scale] before:duration-500 before:ease-spring hover:before:scale-y-100',
                story.type === 'chapter' && 'bg-purple-500/[0.02] before:bg-[rgb(var(--accent-fan-rgb))]',
            )}
            style={{ '--i': index } as React.CSSProperties}
            // Mouse-only affordance: click anywhere on the card. The real link is
            // the title anchor below — that is what carries focus, keyboard
            // activation, middle-click / open-in-new-tab, and a crawlable href.
            onClick={handleCardClick}
        >
            <div className="flex gap-2.5 sm:gap-3">
                {/* Avatar */}
                <div className="shrink-0 pt-0.5">
                    <div
                        className={cn(
                            'h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center transition-[scale] duration-500 ease-spring group-hover:scale-110',
                            story.type === 'chapter'
                                ? 'bg-purple-500/10 border-purple-500/20'
                                : 'bg-primary/10 border-primary/20',
                        )}
                    >
                        <span
                            className={cn(
                                'font-bold text-[11px] sm:text-xs',
                                story.type === 'chapter' ? 'text-purple-500' : 'text-primary',
                            )}
                        >
                            {authorName.charAt(0) || 'A'}
                        </span>
                    </div>
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                    {/* Why this is in the feed (recommended feeds only) */}
                    {story.reason && ReasonIcon && (
                        <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] font-medium text-muted-foreground">
                            <ReasonIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{story.reason.text}</span>
                        </div>
                    )}
                    {/* Title + Meta Row */}
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <h3 className="text-[15px] sm:text-[16px] font-semibold text-foreground leading-snug group-hover:text-primary/90 transition-colors truncate">
                                <Link
                                    href={`/stories/${story.slug || story._id}`}
                                    // Same destination as the card click; stop the
                                    // bubble so we don't also fire router.push.
                                    onClick={(e) => e.stopPropagation()}
                                    className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-sm"
                                >
                                    {story.title}
                                </Link>
                            </h3>
                            {subtitle && (
                                <div className="text-[11px] sm:text-[12px] text-muted-foreground truncate">
                                    {subtitle}
                                </div>
                            )}
                            {authorUsername ? (
                                <Link
                                    href={`/profile/${authorUsername}`}
                                    className="text-[11px] sm:text-[12px] text-muted-foreground hover:underline truncate"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    @{authorUsername}
                                </Link>
                            ) : (
                                <div className="text-[11px] sm:text-[12px] text-muted-foreground truncate">
                                    {authorName}
                                </div>
                            )}
                        </div>
                        <div className="text-[11px] sm:text-[12px] text-muted-foreground shrink-0">{dateLabel}</div>
                    </div>

                    {/* Description (post-style) */}
                    <p className="text-[13px] sm:text-[14px] text-foreground/85 line-clamp-2 leading-relaxed">
                        {story.description}
                    </p>
                    {/* Actions */}
                    <div className="flex items-center justify-between pt-1 text-muted-foreground">
                        <div className="flex items-center gap-4">
                            {showLike && (
                                <button
                                    className={cn(
                                        'flex items-center gap-1 text-[10px] transition-colors',
                                        liked ? 'text-red-500' : 'hover:text-red-500',
                                    )}
                                    onClick={handleLike}
                                    aria-label={liked ? 'Unlike story' : 'Like story'}
                                >
                                    <Burst count={likeBurst} active={liked} className="text-[11px] [--spark-b:#ff9a62]">
                                        <Heart className={cn('h-3.5 w-3.5', liked && 'fill-current')} />
                                    </Burst>
                                    <RollingNumber value={likeCount} />
                                </button>
                            )}

                            {showReads && (
                                <div className="flex items-center gap-1 text-[10px]">
                                    <Eye className="h-3.5 w-3.5" />
                                    <span>{story.stats.totalReads}</span>
                                </div>
                            )}

                            {showBranchCount && (
                                <div className="flex items-center gap-1 text-[10px]">
                                    <GitBranch className="h-3.5 w-3.5" />
                                    <span>{story.stats.totalBranches}</span>
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {showBookmark && (
                                <button
                                    className={cn(
                                        'p-2 rounded-full transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center',
                                        bookmarked
                                            ? 'text-amber-500 bg-amber-500/10'
                                            : 'hover:bg-primary/10 hover:text-amber-500',
                                    )}
                                    onClick={handleBookmark}
                                    aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
                                >
                                    <Burst
                                        count={bookmarkBurst}
                                        active={bookmarked}
                                        className="text-[11px] [--spark-b:#fde68a]"
                                    >
                                        <Bookmark className={cn('h-3.5 w-3.5', bookmarked && 'fill-current')} />
                                    </Burst>
                                </button>
                            )}

                            {showShare && (
                                <button
                                    className="p-1 rounded-full hover:bg-primary/10 hover:text-primary transition-colors"
                                    onClick={handleShare}
                                    aria-label="Share story"
                                >
                                    <Share2 className="h-3.5 w-3.5" />
                                </button>
                            )}
                            <button
                                className="p-1 rounded-full hover:bg-destructive/10 hover:text-destructive transition-colors"
                                onClick={handleReport}
                                aria-label="Report story"
                            >
                                <Flag className="h-3.5 w-3.5" />
                            </button>
                            {onFeedback && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            className="p-1 rounded-full hover:bg-primary/10 hover:text-foreground transition-colors"
                                            onClick={(e) => e.stopPropagation()}
                                            aria-label="More options"
                                        >
                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    {/* Portalled, but React events still bubble to the card. */}
                                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                        <DropdownMenuItem onSelect={() => onFeedback(story, 'not_interested')}>
                                            <EyeOff />
                                            Not interested in this story
                                        </DropdownMenuItem>
                                        {story.author?._id && (
                                            <DropdownMenuItem onSelect={() => onFeedback(story, 'mute_author')}>
                                                <VolumeX />
                                                Mute {authorUsername ? `@${authorUsername}` : 'this author'} in your
                                                feed
                                            </DropdownMenuItem>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// PERFORMANCE: Export memoized version with shallow prop comparison
export const StoryCard = React.memo(StoryCardComponent);
