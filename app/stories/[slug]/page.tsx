'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { MobileMenuButton } from '@/components/layout/MobileMenu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { StoryDetailSkeleton } from '@/components/skeletons/StoryDetailSkeleton';
import { BookOpen, GitBranch, Heart, User, Share2, ArrowLeft, Bookmark, Eye, Clock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { useReadTracking } from '@/hooks/useReadTracking';

interface Story {
    _id: string;
    title: string;
    description: string;
    genre: string;
    tags?: string[];
    author: {
        _id: string;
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
    slug?: string;
}

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug: string;
    branchType: 'canonical' | 'fanfiction';
    author: {
        displayName: string;
    };
    createdAt: string;
}

export default function StoryPage() {
    const params = useParams();
    const router = useRouter();
    const storySlug = params.slug as string;

    const [story, setStory] = useState<Story | null>(null);
    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(true);
    const [liked, setLiked] = useState(false);
    const [bookmarked, setBookmarked] = useState(false);
    const { user, token } = useAuth();

    // Track story read
    useReadTracking('story', story?._id || null, !loading && !!story);

    useEffect(() => {
        fetchStory();
        fetchChapters();
    }, [storySlug]);

    useEffect(() => {
        if (story && user && token) {
            checkLikeStatus();
            checkBookmarkStatus();
        }
    }, [story, user, token]);

    const fetchStory = async () => {
        try {
            const response = await fetch(`/api/stories/${storySlug}`);
            if (response.ok) {
                const data = await response.json();
                setStory(data.story);
            }
        } catch (error) {
            console.error('Failed to fetch story:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchChapters = async () => {
        try {
            const response = await fetch(`/api/stories/${storySlug}/chapters`);
            if (response.ok) {
                const data = await response.json();
                setChapters(data.chapters);
            }
        } catch (error) {
            console.error('Failed to fetch chapters:', error);
        }
    };

    const checkLikeStatus = async () => {
        if (!story?._id || !token) return;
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
        if (!story?._id || !token) return;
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

    const handleLike = async () => {
        if (!token || !story) return;

        // Optimistic update
        const previousLiked = liked;
        const previousLikesCount = story.stats.totalLikes;

        setLiked(!previousLiked);
        setStory(prev => prev ? {
            ...prev,
            stats: {
                ...prev.stats,
                totalLikes: previousLiked ? prev.stats.totalLikes - 1 : prev.stats.totalLikes + 1
            }
        } : null);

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
                // Refetch to get accurate count
                fetchStory();
            } else {
                // Rollback on error
                setLiked(previousLiked);
                setStory(prev => prev ? {
                    ...prev,
                    stats: {
                        ...prev.stats,
                        totalLikes: previousLikesCount
                    }
                } : null);
            }
        } catch (error) {
            console.error('Failed to like story:', error);
            // Rollback on error
            setLiked(previousLiked);
            setStory(prev => prev ? {
                ...prev,
                stats: {
                    ...prev.stats,
                    totalLikes: previousLikesCount
                }
            } : null);
        }
    };

    const handleBookmark = async () => {
        if (!token || !story) return;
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
    };

    const handleShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: story?.title,
                    text: `Read "${story?.title}" on Kostry`,
                    url: window.location.href,
                });
            } catch (err) {
                console.error('Share failed:', err);
            }
        } else {
            navigator.clipboard.writeText(window.location.href);
        }
    };

    if (loading) {
        return (
            <MainLayout>
                <StoryDetailSkeleton />
            </MainLayout>
        );
    }

    if (!story) {
        return (
            <MainLayout>
                <div className="p-20 text-center space-y-4">
                    <h1 className="text-2xl font-bold text-foreground">Universe not found</h1>
                    <Button onClick={() => router.push('/explore')} variant="outline" className="border-border">
                        Return to Explore
                    </Button>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 gap-4">
                    {/* Back Button - only on desktop */}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="hidden sm:flex rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>

                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Story</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">{story.stats.totalChapters} chapters</p>
                    </div>

                    {/* Mobile Menu - only on mobile, top-right */}
                    <div className="sm:hidden">
                        <MobileMenuButton />
                    </div>
                </header>

                <div className="p-2 sm:p-4 space-y-3 sm:space-y-6">
                    {/* Story Details Card */}
                    <div className="space-y-2 sm:space-y-4">
                        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[8px] sm:text-[10px] uppercase tracking-wider font-black">
                                {story.genre}
                            </span>
                            {(story.tags || []).slice(0, 3).map((tag) => (
                                <span key={tag} className="px-1.5 py-0.5 rounded-full bg-card border border-border text-muted-foreground text-[8px] sm:text-[10px] uppercase tracking-wider font-bold">
                                    #{tag}
                                </span>
                            ))}
                        </div>

                        <h1 className="text-xl sm:text-3xl font-black text-foreground tracking-tight leading-tight">
                            {story.title}
                        </h1>

                        <p className="text-xs sm:text-[17px] text-foreground/80 leading-relaxed font-serif line-clamp-3 sm:line-clamp-none">
                            {story.description}
                        </p>

                        <div className="flex items-center justify-between py-2 sm:py-4 border-y border-border">
                            <Link
                                href={`/profile/${story.author?.username}`}
                                className="flex items-center gap-2 sm:gap-3 group min-w-0 flex-1"
                            >
                                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[10px] sm:text-xs font-black text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-all flex-shrink-0">
                                    {(story.author?.displayName || story.author?.username || 'A').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="text-foreground font-black text-xs sm:text-[15px] group-hover:underline truncate">{story.author?.displayName || story.author?.username || 'Unknown Author'}</div>
                                    <div className="text-[10px] sm:text-xs text-muted-foreground truncate">@{story.author?.username}</div>
                                </div>
                            </Link>

                            <div className="flex gap-1 sm:gap-2 flex-shrink-0">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn(
                                        "rounded-full h-7 w-7 sm:h-9 sm:w-9 transition-colors",
                                        liked ? "text-red-500 bg-red-500/10" : "text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                                    )}
                                    onClick={handleLike}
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
                                >
                                    <Bookmark className={cn("h-4 w-4 sm:h-5 sm:w-5", bookmarked && "fill-current")} />
                                </Button>
                                <Button variant="ghost" size="icon" className="rounded-full h-7 w-7 sm:h-9 sm:w-9 text-muted-foreground hover:text-primary hover:bg-primary/10" onClick={handleShare}>
                                    <Share2 className="h-4 w-4 sm:h-5 sm:w-5" />
                                </Button>
                            </div>
                        </div>

                        <div className="flex gap-4 sm:gap-6 text-xs sm:text-[14px]">
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <span className="font-black text-foreground">{story.stats.totalReads}</span>
                                <span className="text-muted-foreground tracking-tight">Reads</span>
                            </div>
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <span className="font-black text-foreground">{story.stats.totalLikes}</span>
                                <span className="text-muted-foreground tracking-tight">Likes</span>
                            </div>
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <span className="font-black text-foreground">{story.stats.totalBranches}</span>
                                <span className="text-muted-foreground tracking-tight">Branches</span>
                            </div>
                        </div>
                    </div>

                    {/* Chapters Section */}
                    <div className="space-y-2 sm:space-y-4 pt-2 sm:pt-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base sm:text-xl font-black text-foreground flex items-center gap-1.5 sm:gap-2">
                                <BookOpen className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                                Chapters
                            </h2>
                            <div className="flex gap-1 sm:gap-2">
                                <Link href={`/stories/${story.slug || story._id}/tree`} className="hidden sm:block">
                                    <Button variant="ghost" size="sm" className="text-muted-foreground hover:bg-card gap-1.5 font-bold h-8 rounded-full px-4 text-xs">
                                        <GitBranch className="h-3.5 w-3.5" />
                                        Visual Tree
                                    </Button>
                                </Link>
                                <Link href={`/stories/${story.slug || story._id}/universe`}>
                                    <Button variant="ghost" size="sm" className="text-primary hover:bg-primary/10 gap-1 sm:gap-1.5 font-bold h-7 sm:h-8 rounded-full px-2 sm:px-4 text-[10px] sm:text-xs">
                                        <GitBranch className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                        <span className="hidden sm:inline">View Universe</span>
                                        <span className="sm:hidden">Universe</span>
                                    </Button>
                                </Link>
                            </div>
                        </div>

                        <div className="space-y-2 sm:space-y-3">
                            {chapters.map((chapter) => (
                                <Link key={chapter._id} href={`/stories/${storySlug}/chapters/${chapter.slug || chapter._id}`}>
                                    <div className="group relative rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/50 transition-all duration-300 p-3 sm:p-5">
                                        <div className="flex items-center justify-between gap-2 sm:gap-4">
                                            <div className="space-y-1 sm:space-y-2 flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                                    <span className={cn(
                                                        "px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0",
                                                        chapter.branchType === 'canonical'
                                                            ? "bg-foreground text-background border-foreground"
                                                            : "bg-primary/10 text-primary border-primary/20"
                                                    )}>
                                                        Ch. {chapter.chapterNumber}
                                                    </span>
                                                    <span className="text-[9px] sm:text-[11px] text-muted-foreground font-bold hidden sm:inline">
                                                        {new Date(chapter.createdAt).toLocaleDateString()}
                                                    </span>
                                                </div>
                                                <h3 className="text-sm sm:text-lg font-black text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                                    {chapter.title}
                                                </h3>
                                                <div className="flex items-center gap-1 sm:gap-1.5">
                                                    <span className="text-[10px] sm:text-xs text-muted-foreground">Contribution by</span>
                                                    <span className="text-[10px] sm:text-xs text-foreground font-bold truncate">{chapter.author.displayName}</span>
                                                </div>
                                            </div>
                                            <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:border-primary group-hover:text-primary transition-all flex-shrink-0">
                                                <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4" />
                                            </div>
                                        </div>
                                    </div>
                                </Link>
                            ))}

                            {chapters.length === 0 && (
                                <div className="flex flex-col items-center justify-center py-12 sm:py-20 border border-dashed border-border rounded-xl sm:rounded-2xl bg-card/10">
                                    <BookOpen className="h-8 w-8 sm:h-10 sm:w-10 text-muted-foreground/20 mb-3 sm:mb-4" />
                                    <p className="text-muted-foreground text-xs sm:text-[15px]">The first page is yet to be written.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}

function ChevronRight(props: any) {
    return (
        <svg
            {...props}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="m9 18 6-6-6-6" />
        </svg>
    );
}
