'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    ChevronRight,
    GitBranch,
    Heart,
    MessageCircle,
    Share2,
    Flag,
    Type,
    MoreHorizontal,
    ArrowLeft,
    Bookmark
} from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { CommentThread } from '@/components/comments/CommentThread';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug: string;
    content: string;
    author: {
        username: string;
        displayName: string;
        avatar?: string;
    };
    branchType: 'canonical' | 'fanfiction';
    stats: {
        likes: number;
        comments: number;
    };
    createdAt: string;
    parentChapter?: {
        _id: string;
        title: string;
        slug: string;
        chapterNumber: string;
    };
}

interface ChapterReaderProps {
    storyId: string;
    chapterId: string;
}

export function ChapterReader({ storyId, chapterId }: ChapterReaderProps) {
    const { user, token } = useAuth();
    const [chapter, setChapter] = useState<Chapter | null>(null);
    const [branches, setBranches] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(true);
    const [liked, setLiked] = useState(false);
    const [bookmarked, setBookmarked] = useState(false);

    // UI State for readability (placeholder for now)
    const [fontSize, setFontSize] = useState('text-lg');

    useEffect(() => {
        fetchChapter();
    }, [chapterId]);

    useEffect(() => {
        if (chapter?._id && user && token) {
            checkBookmarkStatus();
            checkLikeStatus();
        }
    }, [chapter?._id, user, token]);

    const fetchChapter = async () => {
        try {
            const response = await fetch(`/api/chapters/${chapterId}`);
            if (response.ok) {
                const data = await response.json();
                setChapter(data.chapter);
                setBranches(data.children || []);
                // Check if user liked? (Requires API support or assumption)
                // For now, simpler like toggle logic assumes false initially
            }
        } catch (error) {
            console.error('Failed to fetch chapter:', error);
        } finally {
            setLoading(false);
        }
    };

    // fetchBranches removed as children are now returned with chapter details

    const handleLike = async () => {
        if (!token) return; // Should show login modal
        if (!chapter) return;

        // Optimistic update
        const previousLiked = liked;
        const previousLikesCount = chapter.stats?.likes || 0;

        setLiked(!previousLiked);
        setChapter(prev => prev ? {
            ...prev,
            stats: {
                ...prev.stats,
                likes: Math.max(0, previousLiked ? prev.stats.likes - 1 : prev.stats.likes + 1)
            }
        } : null);

        try {
            const method = previousLiked ? 'DELETE' : 'POST';
            const url = previousLiked
                ? `/api/likes?chapterId=${chapter._id}`
                : '/api/likes';

            const body = previousLiked ? undefined : JSON.stringify({ chapterId: chapter._id });

            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body,
            });

            if (!response.ok) {
                // Handle split brain scenarios
                if (response.status === 400 && !previousLiked) {
                    // Tried to like, but backend says already liked.
                    // UI is now true (optimistic), so this is actually correct sync.
                    return;
                }
                if (response.status === 404 && previousLiked) {
                    // Tried to unlike, but backend says not found.
                    // UI is now false (optimistic), so this is actually correct sync.
                    return;
                }

                // If other error, revert
                throw new Error('Action failed');
            }
        } catch (error) {
            console.error('Failed to toggle like:', error);
            // Revert optimistic update
            setLiked(previousLiked);
            setChapter(prev => prev ? {
                ...prev,
                stats: {
                    ...prev.stats,
                    likes: previousLikesCount
                }
            } : null);
        }
    };

    const checkLikeStatus = async () => {
        if (!chapter?._id || !token) return;
        try {
            const response = await fetch(`/api/likes/check?chapterId=${chapter._id}`, {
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
        if (!chapter?._id || !token) return;
        try {
            const response = await fetch(`/api/bookmarks/check?chapterId=${chapter._id}`, {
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

    const handleBookmark = async () => {
        if (!token || !chapter) return;
        try {
            const response = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ chapterId: chapter._id }),
            });
            if (response.ok) {
                const data = await response.json();
                setBookmarked(data.bookmarked);
            }
        } catch (error) {
            console.error('Failed to bookmark chapter:', error);
        }
    };

    const handleShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: chapter?.title,
                    text: `Read "${chapter?.title}" on Kostry`,
                    url: window.location.href,
                });
            } catch (err) {
                console.error('Share failed:', err);
            }
        } else {
            // Fallback to clipboard
            navigator.clipboard.writeText(window.location.href);
            // Could add toast here
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-20">
                <div className="text-white/40 animate-pulse">Loading story...</div>
            </div>
        );
    }

    if (!chapter) {
        return (
            <div className="flex justify-center py-20">
                <div className="text-white/40">Chapter not found</div>
            </div>
        );
    }

    return (
        <div className="relative">
            <div className="grid grid-cols-1 lg:grid-cols-[80px_1fr_300px] gap-8">

                {/* 1. Left Sidebar: Floating Actions */}
                <div className="hidden lg:flex flex-col gap-6 sticky top-24 h-fit items-center">
                    <ActionGroup>
                        <ActionButton
                            icon={Heart}
                            label={(chapter.stats?.likes || 0).toString()}
                            active={liked}
                            onClick={handleLike}
                        />
                        <ActionButton
                            icon={MessageCircle}
                            label={(chapter.stats?.comments || 0).toString()}
                        />
                    </ActionGroup>

                    <ActionGroup>
                        <ActionButton
                            icon={Bookmark}
                            active={bookmarked}
                            onClick={handleBookmark}
                        />
                        <ActionButton icon={Share2} onClick={handleShare} />
                        <ActionButton icon={Type} /> {/* Readability */}
                    </ActionGroup>

                    <ActionGroup>
                        <ActionButton icon={Flag} />
                    </ActionGroup>
                </div>

                {/* 2. Center Column: Content */}
                <main className="min-w-0">
                    <header className="mb-12 text-center md:text-left">
                        <div className="flex items-center gap-3 justify-center md:justify-start mb-6 text-xs font-bold tracking-wider uppercase">
                            <Badge variant="outline" className="border-white/10 text-white/60 bg-white/5 hover:bg-white/10 px-3 py-1">
                                Chapter {chapter.chapterNumber}
                            </Badge>
                            {chapter.branchType === 'fanfiction' && (
                                <Badge variant="outline" className="border-purple-500/30 text-purple-400 bg-purple-500/5 px-3 py-1">
                                    Fan Fiction
                                </Badge>
                            )}
                            <span className="text-white/20">•</span>
                            <span className="text-white/40">
                                {new Date(chapter.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                            </span>
                        </div>

                        <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif font-bold text-white leading-tight mb-8">
                            {chapter.title}
                        </h1>

                        <div className="flex items-center gap-4 justify-center md:justify-start">
                            <Avatar className="h-10 w-10 border border-white/10">
                                <AvatarImage src={chapter.author.avatar} />
                                <AvatarFallback className="bg-white/10 text-white/60">
                                    {chapter.author.displayName?.[0]}
                                </AvatarFallback>
                            </Avatar>
                            <div className="text-left">
                                <div className="text-sm font-bold text-white/90">
                                    {chapter.author.displayName}
                                </div>
                                <div className="text-xs text-white/40">
                                    @{chapter.author.username}
                                </div>
                            </div>
                        </div>
                    </header>

                    <div className="relative">
                        {/* Reading Content */}
                        <article className={`
                            prose prose-invert max-w-none 
                            ${fontSize} leading-relaxed
                            prose-headings:font-serif prose-headings:font-normal prose-headings:text-white/90
                            prose-p:text-white/80 prose-p:font-light
                            prose-strong:text-white/90 prose-strong:font-medium
                            prose-blockquote:border-l-amber-500/50 prose-blockquote:bg-white/[0.02] prose-blockquote:py-2 prose-blockquote:pl-6
                        `}>
                            {chapter.content.split('\n').map((paragraph, idx) => (
                                paragraph.trim() ? <p key={idx}>{paragraph}</p> : <br key={idx} />
                            ))}
                        </article>

                        {/* Divider */}
                        <div className="my-16 flex items-center gap-4">
                            <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent w-full"></div>
                            <div className="text-white/20">§</div>
                            <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent w-full"></div>
                        </div>

                        {/* Mobile Actions (Visible only on small screens) */}
                        <div className="lg:hidden flex justify-between items-center py-6 border-y border-white/5 mb-8">
                            <div className="flex gap-4">
                                <ActionButton icon={Heart} label={(chapter.stats?.likes || 0).toString()} active={liked} onClick={handleLike} />
                                <ActionButton icon={MessageCircle} label={(chapter.stats?.comments || 0).toString()} />
                                <ActionButton icon={Bookmark} active={bookmarked} onClick={handleBookmark} />
                            </div>
                            <ActionButton icon={Share2} onClick={handleShare} />
                        </div>

                        {/* Comments Section (In-flow for now) */}
                        <div id="comments" className="mt-12">
                            <h3 className="text-xl font-serif text-white/90 mb-6">Discussion</h3>
                            <CommentThread targetType="chapter" targetId={chapter._id} />
                        </div>
                    </div>
                </main>

                {/* 3. Right Sidebar: Navigation */}
                <aside className="hidden lg:block sticky top-24 h-fit space-y-8">
                    {/* Navigation Block */}
                    <div className="bg-white/[0.02] backdrop-blur-sm border border-white/5 rounded-2xl p-6">
                        <div className="flex items-center gap-2 mb-6">
                            <GitBranch className="h-4 w-4 text-amber-500" />
                            <h3 className="text-xs font-bold text-white/60 uppercase tracking-wider">Navigation</h3>
                        </div>

                        {chapter.parentChapter ? (
                            <div className="mb-6 pb-6 border-b border-white/5">
                                <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-3">
                                    {chapter.parentChapter.chapterNumber === '1' ? 'Base Chapter' : 'Previous'}
                                </h4>
                                <Link href={`/stories/${storyId}/chapters/${chapter.parentChapter.slug || chapter.parentChapter._id}`}>
                                    <div className="group flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 hover:border-amber-500/30 transition-all">
                                        <div className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center text-white/40 group-hover:text-amber-500 transition-colors">
                                            <ArrowLeft className="h-4 w-4" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-xs font-medium text-white/80 group-hover:text-white truncate transition-colors">
                                                {chapter.parentChapter.title}
                                            </div>
                                            <div className="text-[10px] text-white/40">
                                                {chapter.parentChapter.chapterNumber === '1' ? 'Story Start' : 'Return to parent'}
                                            </div>
                                        </div>
                                    </div>
                                </Link>
                            </div>
                        ) : (
                            <div className="mb-6 pb-6 border-b border-white/5">
                                <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-3">
                                    Current Location
                                </h4>
                                <div className="group flex items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 cursor-default">
                                    <div className="h-8 w-8 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-500">
                                        <GitBranch className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-xs font-medium text-amber-500 truncate">
                                            Base Chapter
                                        </div>
                                        <div className="text-[10px] text-amber-500/60">
                                            Story Start
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center gap-2 mb-4">
                            <GitBranch className="h-4 w-4 text-amber-500" />
                            <h3 className="text-xs font-bold text-white/60 uppercase tracking-wider">Next Options</h3>
                        </div>

                        {branches.length > 0 ? (
                            <div className="space-y-4">
                                {branches.map((branch) => (
                                    <div
                                        key={branch._id}
                                        className="group cursor-pointer relative pl-4 border-l border-white/10 hover:border-amber-500/50 transition-colors"
                                        onClick={() => window.location.href = `/stories/${storyId}/chapters/${branch.slug || branch._id}`}
                                    >
                                        <div className="text-sm font-medium text-white/80 group-hover:text-white transition-colors line-clamp-2 mb-1">
                                            {branch.title}
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-white/40">
                                            <span>Ch {branch.chapterNumber}</span>
                                            <span>•</span>
                                            <span>{branch.author.displayName}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8">
                                <div className="text-sm text-white/40 mb-4">No continuation yet</div>
                            </div>
                        )}

                        <div className="mt-8 pt-6 border-t border-white/5">
                            {user ? (
                                <Button
                                    className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-10 text-xs tracking-wide uppercase"
                                    onClick={() => window.location.href = `/stories/${storyId}/contribute?from=${chapterId}`}
                                >
                                    Write Next Chapter
                                </Button>
                            ) : (
                                <div className="text-center">
                                    <Button variant="outline" className="w-full border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs">Login to Contribute</Button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Table of Contents / Map placeholder */}
                    <div className="rounded-2xl border border-white/5 p-6 opacity-50 hover:opacity-100 transition-opacity">
                        <h4 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-2">Story Map</h4>
                        <div className="h-24 bg-white/5 rounded flex items-center justify-center text-[10px] text-white/20">
                            Visualization Coming Soon
                        </div>
                    </div>
                </aside>

            </div>
        </div>
    );
}

// Helpers
function ActionGroup({ children }: { children: React.ReactNode }) {
    return <div className="flex flex-col gap-2 p-2 rounded-full bg-white/[0.02] border border-white/5">{children}</div>;
}

function ActionButton({ icon: Icon, label, active, onClick }: { icon: any, label?: string, active?: boolean, onClick?: () => void }) {
    return (
        <button
            onClick={onClick}
            className={`
                h-10 w-10 flex items-center justify-center rounded-full transition-all duration-300 group relative
                ${active ? 'text-amber-500 bg-amber-500/10' : 'text-white/40 hover:text-white hover:bg-white/10'}
            `}
        >
            <Icon className={`h-5 w-5 ${active ? 'fill-current' : ''}`} />
            {label && (
                <span className="absolute left-12 bg-black border border-white/10 px-2 py-1 rounded text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                    {label}
                </span>
            )}
        </button>
    );
}
