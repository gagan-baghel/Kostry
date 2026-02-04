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
const StoryCardComponent = ({ story, variant = 'feed' }: StoryCardProps) => {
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

    const showLike = variant === 'profile' || variant === 'bookmarks';
    const showShare = variant === 'profile' || variant === 'bookmarks';
    const showBookmark = true;
    const showBranchCount = true;
    const showReads = true;

    return (
        <div
            className={cn(
                "group cursor-pointer px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border/60 hover:bg-card/40 transition-colors",
                story.type === 'chapter' && "bg-purple-500/[0.02]"
            )}
            onClick={handleCardClick}
        >
            <div className="flex gap-2.5 sm:gap-3">
                {/* Avatar */}
                <div className="shrink-0 pt-0.5">
                    <div className={cn(
                        "h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center",
                        story.type === 'chapter'
                            ? "bg-purple-500/10 border-purple-500/20"
                            : "bg-primary/10 border-primary/20"
                    )}>
                        <span className={cn(
                            "font-bold text-[11px] sm:text-xs",
                            story.type === 'chapter' ? "text-purple-500" : "text-primary"
                        )}>
                            {story.author?.displayName?.charAt(0) || 'U'}
                        </span>
                    </div>
                </div>

                <div className="flex-1 min-w-0 space-y-0.5">
                    {/* Top line */}
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <Link
                                href={`/profile/${story.author?.username || ''}`}
                                className="font-semibold text-foreground hover:underline truncate text-[13px] sm:text-[14px]"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {story.author?.displayName || 'Anonymous'}
                            </Link>
                            <span className="text-muted-foreground text-[10px]">·</span>
                            <span className="text-muted-foreground text-[10px] whitespace-nowrap">{timeAgoText}</span>
                        </div>
                        <Badge
                            variant="secondary"
                            className={cn(
                                "text-[9px] px-2 py-0.5 border shrink-0 rounded-full",
                                story.type === 'chapter'
                                    ? "bg-muted text-muted-foreground border-border"
                                    : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
                            )}
                        >
                            {story.genre}
                        </Badge>
                    </div>

                    <div className="text-[10px] text-muted-foreground truncate">@{story.author?.username || 'unknown'}</div>

                    {/* Title */}
                    <h3 className="text-[15px] sm:text-[16px] font-extrabold text-foreground leading-snug group-hover:text-primary/90 transition-colors">
                        {story.title}
                    </h3>

                    {/* Description */}
                    <p className="text-[12px] sm:text-[13px] text-foreground/80 line-clamp-2 leading-relaxed">
                        {story.description}
                    </p>

                    {/* Tags */}
                    {(story.type === 'chapter' || (story.tags && story.tags.length > 0)) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                            {story.type === 'chapter' && (
                                <Badge variant="secondary" className="bg-purple-500/10 text-purple-500 border-purple-500/20 hover:bg-purple-500/20 text-[8px] font-black tracking-widest px-1.5 py-0.5 uppercase">
                                    Chapter
                                </Badge>
                            )}
                            {story.tags?.slice(0, 2).map(tag => (
                                <span key={tag} className="text-primary/80 hover:underline text-[10px]">#{tag}</span>
                            ))}
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-between pt-1 text-muted-foreground">
                        <div className="flex items-center gap-4">
                            {showLike && (
                                <button
                                    className={cn(
                                        "flex items-center gap-1 text-[10px] transition-colors",
                                        liked ? "text-red-500" : "hover:text-red-500"
                                    )}
                                    onClick={handleLike}
                                    aria-label={liked ? "Unlike story" : "Like story"}
                                >
                                    <Heart className={cn("h-3.5 w-3.5", liked && "fill-current")} />
                                    <span>{likeCount}</span>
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
                                        "p-1 rounded-full transition-colors",
                                        bookmarked
                                            ? "text-amber-500 bg-amber-500/10"
                                            : "hover:bg-primary/10 hover:text-amber-500"
                                    )}
                                    onClick={handleBookmark}
                                    aria-label={bookmarked ? "Remove bookmark" : "Bookmark story"}
                                >
                                    <Bookmark className={cn("h-3.5 w-3.5", bookmarked && "fill-current")} />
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
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// PERFORMANCE: Export memoized version with shallow prop comparison
export const StoryCard = React.memo(StoryCardComponent);
