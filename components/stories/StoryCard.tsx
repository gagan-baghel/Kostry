import { Badge } from '@/components/ui/badge';
import { BookOpen, GitBranch, Heart, Eye, Bookmark, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';

interface StoryCardProps {
    story: {
        _id: string;
        title: string;
        slug?: string;
        description: string;
        genre: string;
        tags?: string[];
        author: {
            username: string;
            displayName: string;
        };
        stats: {
            totalChapters: number;
            totalBranches: number;
            totalReads: number;
            totalLikes: number;
        };
        createdAt: string;
        type?: 'story' | 'chapter';
    };
    compact?: boolean;
}

// PERFORMANCE: Wrap in React.memo to prevent re-renders when props haven't changed
// This is critical for list performance - prevents all cards from re-rendering when one changes
const StoryCardComponent = ({ story, compact = false }: StoryCardProps) => {
    const router = useRouter();
    const { user, token } = useAuth();
    const [liked, setLiked] = useState(false);
    const [bookmarked, setBookmarked] = useState(false);
    const [likeCount, setLikeCount] = useState(story.stats.totalLikes);

    useEffect(() => {
        if (story._id && user && token) {
            checkLikeStatus();
            checkBookmarkStatus();
        }
    }, [story._id, user, token]);

    const checkLikeStatus = async () => {
        if (!token) return;
        try {
            const response = await fetch(`/api/likes/check?storyId=${story._id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (response.ok) {
                const data = await response.json();
                setLiked(data.liked);
            }
        } catch (error) {
            console.error('Failed to check like status:', error);
        }
    };

    const checkBookmarkStatus = async () => {
        if (!token) return;
        try {
            const response = await fetch(`/api/bookmarks/check?storyId=${story._id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to check bookmark status:', error);
        }
    };

    // PERFORMANCE: Memoize handleLike to prevent recreation on every render
    const handleLike = useCallback(async (e: React.MouseEvent) => {
        e.stopPropagation();

        // Redirect to login if not authenticated
        if (!user || !token) {
            router.push('/login');
            return;
        }

        // Optimistic update
        const previousLiked = liked;
        const previousCount = likeCount;

        setLiked(!previousLiked);
        setLikeCount(Math.max(0, previousLiked ? likeCount - 1 : likeCount + 1));

        try {
            const response = await fetch('/api/likes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ storyId: story._id }),
            });

            if (response.ok) {
                const data = await response.json();
                setLiked(data.liked);
            } else {
                // Rollback
                setLiked(previousLiked);
                setLikeCount(previousCount);
            }
        } catch (error) {
            console.error('Failed to like story:', error);
            // Rollback
            setLiked(previousLiked);
            setLikeCount(previousCount);
        }
    }, [user, token, router, liked, likeCount, story._id]);

    // PERFORMANCE: Memoize handleBookmark to prevent recreation on every render
    const handleBookmark = useCallback(async (e: React.MouseEvent) => {
        e.stopPropagation();

        // Redirect to login if not authenticated
        if (!user || !token) {
            router.push('/login');
            return;
        }

        try {
            const response = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ storyId: story._id }),
            });

            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to bookmark story:', error);
        }
    }, [user, token, router, story._id]);

    // PERFORMANCE: Memoize handleShare to prevent recreation on every render
    const handleShare = useCallback(async (e: React.MouseEvent) => {
        e.stopPropagation();
        const url = `${window.location.origin}/stories/${story.slug || story._id}`;

        if (navigator.share) {
            try {
                await navigator.share({
                    title: story.title,
                    text: `Read "${story.title}" on Kostry`,
                    url: url,
                });
            } catch (err) {
                console.error('Share failed:', err);
            }
        } else {
            navigator.clipboard.writeText(url);
        }
    }, [story.slug, story._id, story.title]);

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

            <div className="flex-1 space-y-1 min-w-0">
                {/* Author Info & Meta */}
                <div className="flex items-center gap-1 text-sm sm:text-[15px]">
                    <Link
                        href={`/profile/${story.author?.username || ''}`}
                        className="font-bold text-foreground hover:underline transition-colors decoration-primary/50 truncate"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {story.author?.displayName || 'Anonymous'}
                    </Link>
                    <span className="text-muted-foreground font-normal truncate">@{story.author?.username || 'unknown'}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className="text-muted-foreground hover:underline whitespace-nowrap">{timeAgoText}</span>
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
                <div className="flex flex-wrap gap-1.5 sm:gap-2 pt-1 pb-2">
                    {story.type === 'chapter' && (
                        <Badge variant="secondary" className="bg-purple-500/10 text-purple-500 border-purple-500/20 hover:bg-purple-500/20 text-[10px] font-black tracking-widest px-1.5 sm:px-2 py-0 uppercase">
                            Chapter
                        </Badge>
                    )}
                    <Badge
                        variant="secondary"
                        className={cn(
                            "text-[10px] sm:text-xs px-1.5 sm:px-2 py-0 border",
                            story.type === 'chapter'
                                ? "bg-muted text-muted-foreground border-border"
                                : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
                        )}
                    >
                        {story.genre}
                    </Badge>
                    {story.tags?.slice(0, 3).map(tag => (
                        <span key={tag} className="text-primary hover:underline text-[11px] sm:text-xs">#{tag}</span>
                    ))}
                </div>

                {/* Action Icons - horizontal at bottom */}
                <div className="flex items-center justify-between w-full sm:max-w-md pt-1 sm:pt-2 text-muted-foreground group/actions">
                    <button
                        className={cn(
                            "flex items-center gap-1.5 sm:gap-2 transition-colors group/heart touch-target",
                            liked ? "text-red-500" : "hover:text-red-500"
                        )}
                        onClick={handleLike}
                    >
                        <div className={cn(
                            "p-1.5 sm:p-2 rounded-full transition-colors",
                            liked ? "bg-red-500/10" : "group-hover/heart:bg-red-500/10"
                        )}>
                            <Heart className={cn("h-4 w-4 sm:h-[18px] sm:w-[18px]", liked && "fill-current")} />
                        </div>
                        <span className="text-xs sm:text-sm">{likeCount}</span>
                    </button>

                    <button className="flex items-center gap-1.5 sm:gap-2 hover:text-sky-500 transition-colors group/eye touch-target">
                        <div className="p-1.5 sm:p-2 rounded-full group-hover/eye:bg-sky-500/10 transition-colors">
                            <Eye className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                        </div>
                        <span className="text-xs sm:text-sm">{story.stats.totalReads}</span>
                    </button>

                    <button className="flex items-center gap-1.5 sm:gap-2 hover:text-emerald-500 transition-colors group/branch touch-target">
                        <div className="p-1.5 sm:p-2 rounded-full group-hover/branch:bg-emerald-500/10 transition-colors">
                            <GitBranch className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                        </div>
                        <span className="text-xs sm:text-sm">{story.stats.totalBranches}</span>
                    </button>

                    <div className="flex items-center gap-0">
                        <button
                            className={cn(
                                "p-1.5 sm:p-2 rounded-full transition-colors touch-target",
                                bookmarked
                                    ? "text-amber-500 bg-amber-500/10"
                                    : "hover:bg-primary/10 hover:text-amber-500"
                            )}
                            onClick={handleBookmark}
                        >
                            <Bookmark className={cn("h-4 w-4 sm:h-[18px] sm:w-[18px]", bookmarked && "fill-current")} />
                        </button>
                        <button
                            className="p-1.5 sm:p-2 rounded-full hover:bg-primary/10 hover:text-primary transition-colors touch-target"
                            onClick={handleShare}
                        >
                            <Share2 className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                        </button>
                    </div>
                </div>
            </div>
        </div >
    );
};

// PERFORMANCE: Export memoized version with shallow prop comparison
export const StoryCard = React.memo(StoryCardComponent);
