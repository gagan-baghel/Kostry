'use client';

import { useState, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { MobileMenuButton } from '@/components/layout/MobileMenu';
import { StoryCard } from '@/components/stories/StoryCard';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Bookmark, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

// Force dynamic rendering to prevent build-time prerendering
export const dynamic = 'force-dynamic';

interface BookmarkItem {
    _id: string;
    targetType: 'Story' | 'Chapter';
    target: any;
    createdAt: string;
}

export default function BookmarksPage() {
    const { token, user } = useAuth();
    const router = useRouter();
    const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (token) {
            fetchBookmarks();
        } else {
            setLoading(false);
        }
    }, [token]);

    const fetchBookmarks = async () => {
        try {
            const response = await fetch('/api/bookmarks', {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            if (response.ok) {
                const data = await response.json();

                // ✅ CRITICAL: Guard against empty bookmarks and missing IDs
                if (data.bookmarks.length > 0) {
                    // Parallel fetch engagement status for all bookmarks
                    const engagementPromises = data.bookmarks.map((bookmark: BookmarkItem) => {
                        if (!bookmark.target?._id) {
                            return Promise.resolve(null);
                        }

                        const query =
                            bookmark.targetType === 'Chapter'
                                ? `chapterId=${bookmark.target._id}`
                                : `storyId=${bookmark.target._id}`;

                        return fetch(`/api/likes/check?${query}`, {
                            headers: { Authorization: `Bearer ${token}` }
                        })
                            .then(res => (res.ok ? res.json() : null))
                            .catch(() => null);
                    });

                    const engagementResults = await Promise.allSettled(engagementPromises);

                    // ✅ CRITICAL: Merge results back with index alignment
                    const enriched = data.bookmarks.map((bookmark: BookmarkItem, i: number) => {
                        const result = engagementResults[i];
                        if (result?.status === 'fulfilled' && result.value) {
                            return {
                                ...bookmark,
                                target: {
                                    ...bookmark.target,
                                    isLiked: result.value.liked,
                                    isBookmarked: result.value.bookmarked,
                                }
                            };
                        }
                        return bookmark;
                    });

                    setBookmarks(enriched);
                } else {
                    setBookmarks(data.bookmarks);
                }
            }
        } catch (error) {
            console.error('Failed to fetch bookmarks:', error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <MainLayout>
                <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                    <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 gap-4">
                        <div className="flex-1">
                            <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Bookmarks</h1>
                        </div>
                    </header>
                    <div className="flex-1">
                        <StoryCardSkeleton count={3} />
                    </div>
                </div>
            </MainLayout>
        );
    }

    if (!user) {
        return (
            <MainLayout>
                <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center space-y-6">
                    <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bookmark className="h-10 w-10 text-primary" />
                    </div>
                    <div className="space-y-2">
                        <h1 className="text-2xl font-bold text-foreground">Save stories for later</h1>
                        <p className="text-muted-foreground max-w-xs mx-auto">
                            Don't let a good story get away. Log in to bookmark your favorite branches and keep track of them here.
                        </p>
                    </div>
                    <div className="flex gap-4">
                        <Button asChild className="rounded-full px-8 font-bold">
                            <Link href="/login">Log in</Link>
                        </Button>
                        <Button asChild variant="outline" className="rounded-full px-8 font-bold border-border">
                            <Link href="/signup">Sign up</Link>
                        </Button>
                    </div>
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
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Bookmarks</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">@{user.username}</p>
                    </div>

                    {/* Mobile Menu - only on mobile, top-right */}
                    <div className="sm:hidden">
                        <MobileMenuButton />
                    </div>
                </header>

                <div className="flex-1">
                    {bookmarks.length > 0 ? (
                        bookmarks.map((b) => (
                            b.target && <StoryCard key={b._id} story={b.target} />
                        ))
                    ) : (
                        <div className="p-12 text-center space-y-4 max-w-sm mx-auto mt-10">
                            <h2 className="text-2xl font-bold text-foreground">No bookmarks yet</h2>
                            <p className="text-muted-foreground">
                                When you bookmark stories, they'll show up here.
                            </p>
                            <Button asChild variant="outline" className="mt-4 rounded-full border-border">
                                <Link href="/explore">
                                    Explore Stories
                                </Link>
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}
