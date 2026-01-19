'use client';

import { Badge } from '@/components/ui/badge';
import { GitBranch, Heart, Eye, Bookmark, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import React, { useCallback, useMemo } from 'react';
import { useEngagement } from '@/hooks/useEngagement';
import type { StoryCardProps } from '@/lib/types';

// PERFORMANCE: Wrap in React.memo to prevent re-renders when props haven't changed
// This is critical for list performance - prevents all cards from re-rendering when one changes
const StoryCardComponent = ({ story }: StoryCardProps) => {
    const router = useRouter();

    // Use centralized engagement hook
    // PERFORMANCE: /api/stories provides batched engagement data (isLiked, isBookmarked)
    // for all stories in a single request. We pass this data as initial values, and the
    // hook will automatically skip fetching since both values are defined.
    const {
        liked,
        bookmarked,
        likeCount,
        handleLike,
        handleBookmark,
        handleShare,
    } = useEngagement({
        targetType: 'story',
        targetId: story._id,
        initialLikeCount: story.stats?.totalLikes ?? 0,
        initialLiked: story.isLiked ?? false,
        initialBookmarked: story.isBookmarked ?? false,
    });

    // PERFORMANCE: Memoize timeAgo computation to avoid recalculating on every render
    const timeAgoText = useMemo(() => {
        const seconds = Math.floor((new Date().getTime() - new Date(story.createdAt).getTime()) / 1000);
        if (seconds < 60) return 'just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
        return `${Math.floor(seconds / 86400)}d`;
    }, [story.createdAt]);

    // PERFORMANCE: Memoize handleCardClick to prevent recreation on every render
    const handleCardClick = useCallback(() => {
        router.push(`/stories/${story.slug || story._id}`);
    }, [router, story.slug, story._id]);

    return (
        <div
            className={cn(
                "group flex gap-3 sm:gap-4 p-3 sm:p-4 border-b border-border hover:bg-card/30 transition-colors cursor-pointer",
                story.type === 'chapter' && "bg-purple-500/[0.02] border-l-2 border-l-purple-500/30"
            )}
            onClick={handleCardClick}
        >
            {/* Author Avatar Mockup */}
            <div className="shrink-0">
                <div className={cn(
                    "h-9 w-9 sm:h-10 sm:w-10 rounded-full border flex items-center justify-center",
                    story.type === 'chapter'
                        ? "bg-purple-500/10 border-purple-500/20"
                        : "bg-primary/10 border-primary/20"
                )}>
                    <span className={cn(
                        "font-bold text-xs sm:text-sm",
                        story.type === 'chapter' ? "text-purple-500" : "text-primary"
                    )}>
                        {story.author?.displayName?.charAt(0) || 'U'}
                    </span>
                </div>
            </div >

            <div className="flex-1 space-y-0.5 min-w-0">
                {/* Author Info & Meta */}
                <div className="flex items-start justify-between gap-2 text-sm sm:text-[15px]">
                    <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1">
                            <Link
                                href={`/profile/${story.author?.username || ''}`}
                                className="font-bold text-foreground hover:underline transition-colors decoration-primary/50 truncate"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {story.author?.displayName || 'Anonymous'}
                            </Link>
                            <span className="text-muted-foreground text-[11px] sm:text-xs">·</span>
                            <span className="text-muted-foreground text-[11px] sm:text-xs hover:underline whitespace-nowrap">{timeAgoText}</span>
                        </div>
                        <span className="text-muted-foreground text-xs sm:text-[13px] font-normal truncate">@{story.author?.username || 'unknown'}</span>
                    </div>
                    <Badge
                        variant="secondary"
                        className={cn(
                            "text-[10px] sm:text-xs px-1.5 sm:px-2 py-0 border shrink-0 mt-0.5",
                            story.type === 'chapter'
                                ? "bg-muted text-muted-foreground border-border"
                                : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
                        )}
                    >
                        {story.genre}
                    </Badge>
                </div>

                {/* Title */}
                <h3 className="text-base sm:text-lg font-extrabold text-foreground leading-snug group-hover:text-primary/90 transition-colors">
                    {story.title}
                </h3>

                {/* Description */}
                <p className="text-sm sm:text-[15px] text-foreground/90 line-clamp-3 leading-normal">
                    {story.description}
                </p>

                {/* Genre Badge & Tags */}
                {(story.type === 'chapter' || (story.tags && story.tags.length > 0)) && (
                    <div className="flex flex-wrap gap-1.5 sm:gap-2 pt-0.5 pb-1">
                        {story.type === 'chapter' && (
                            <Badge variant="secondary" className="bg-purple-500/10 text-purple-500 border-purple-500/20 hover:bg-purple-500/20 text-[10px] font-black tracking-widest px-1.5 sm:px-2 py-0 uppercase">
                                Chapter
                            </Badge>
                        )}
                        {story.tags?.slice(0, 3).map(tag => (
                            <span key={tag} className="text-primary hover:underline text-[11px] sm:text-xs">#{tag}</span>
                        ))}
                    </div>
                )}

                {/* Action Icons - horizontal at bottom */}
                <div className="flex items-center justify-between w-full sm:max-w-md pt-0 text-muted-foreground group/actions">
                    <button
                        className={cn(
                            "flex items-center gap-1.5 sm:gap-2 transition-colors group/heart touch-target",
                            liked ? "text-red-500" : "hover:text-red-500"
                        )}
                        onClick={handleLike}
                        aria-label={liked ? "Unlike story" : "Like story"}
                    >
                        <div className={cn(
                            "p-1 sm:p-1.5 rounded-full transition-colors",
                            liked ? "bg-red-500/10" : "group-hover/heart:bg-red-500/10"
                        )}>
                            <Heart className={cn("h-4 w-4 sm:h-[18px] sm:w-[18px]", liked && "fill-current")} />
                        </div>
                        <span className="text-xs sm:text-sm">{likeCount}</span>
                    </button>

                    <button className="flex items-center gap-1.5 sm:gap-2 hover:text-sky-500 transition-colors group/eye touch-target" aria-label="View story reads">
                        <div className="p-1 sm:p-1.5 rounded-full group-hover/eye:bg-sky-500/10 transition-colors">
                            <Eye className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                        </div>
                        <span className="text-xs sm:text-sm">{story.stats.totalReads}</span>
                    </button>

                    <button className="flex items-center gap-1.5 sm:gap-2 hover:text-emerald-500 transition-colors group/branch touch-target" aria-label="View story branches">
                        <div className="p-1 sm:p-1.5 rounded-full group-hover/branch:bg-emerald-500/10 transition-colors">
                            <GitBranch className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                        </div>
                        <span className="text-xs sm:text-sm">{story.stats.totalBranches}</span>
                    </button>

                    <button
                        className={cn(
                            "p-1 sm:p-1.5 rounded-full transition-colors touch-target flex items-center justify-center",
                            bookmarked
                                ? "text-amber-500 bg-amber-500/10"
                                : "hover:bg-primary/10 hover:text-amber-500"
                        )}
                        onClick={handleBookmark}
                        aria-label={bookmarked ? "Remove bookmark" : "Bookmark story"}
                    >
                        <Bookmark className={cn("h-4 w-4 sm:h-[18px] sm:w-[18px]", bookmarked && "fill-current")} />
                    </button>

                    <button
                        className="p-1 sm:p-1.5 rounded-full hover:bg-primary/10 hover:text-primary transition-colors touch-target flex items-center justify-center"
                        onClick={handleShare}
                        aria-label="Share story"
                    >
                        <Share2 className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                    </button>
                </div>
            </div>
        </div >
    );
};

// PERFORMANCE: Export memoized version with shallow prop comparison
export const StoryCard = React.memo(StoryCardComponent);

