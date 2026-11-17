'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { StoryCard } from '@/components/stories/StoryCard';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Bookmark, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/client/api';
import type { Story } from '@/lib/types';
import { AuthSwitch } from '@/components/auth/AuthSwitch';
import { PageSkeleton } from '@/components/skeletons/PageSkeleton';

interface BookmarkItem {
    _id: string;
    targetType: 'story' | 'chapter';
    target: Story;
    createdAt: string;
}

export default function BookmarksPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [cursor, setCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(true);
    const sentinelRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (user) {
            fetchBookmarks({ append: false });
        } else if (!authLoading) {
            setLoading(false);
        }
    }, [user, authLoading]);

    const fetchBookmarks = useCallback(
        async (opts?: { append?: boolean }) => {
            try {
                const isAppend = opts?.append === true;
                if (isAppend) {
                    setLoadingMore(true);
                } else {
                    setLoading(true);
                    setBookmarks([]);
                    setCursor(null);
                    setHasMore(true);
                }
                const params = new URLSearchParams();
                params.append('limit', '10');
                if (isAppend && cursor) params.append('cursor', cursor);

                const data = await apiFetch<{
                    bookmarks?: BookmarkItem[];
                    pagination?: { nextCursor?: string | null };
                }>(`/api/bookmarks?${params.toString()}`);
                setBookmarks((prev) => (isAppend ? [...prev, ...(data.bookmarks || [])] : data.bookmarks || []));
                const next = data.pagination?.nextCursor || null;
                setCursor(next);
                setHasMore(Boolean(next));
            } catch (error) {
                console.error('Failed to fetch bookmarks:', error);
            } finally {
                setLoading(false);
                setLoadingMore(false);
            }
        },
        [cursor],
    );

    useEffect(() => {
        if (!sentinelRef.current || loading || loadingMore || !hasMore) return;
        const el = sentinelRef.current;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loadingMore) {
                    fetchBookmarks({ append: true });
                }
            },
            { rootMargin: '200px' },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasMore, loading, loadingMore, cursor, user, fetchBookmarks]);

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
        // Signed-in readers see a skeleton while the session check finishes, never the prompt.
        return (
            <MainLayout>
                <AuthSwitch
                    signedIn={<PageSkeleton />}
                    signedOut={
                        <>
                            <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center space-y-6">
                                <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
                                    <Bookmark className="h-10 w-10 text-primary" />
                                </div>
                                <div className="space-y-2">
                                    <h1 className="text-2xl font-bold text-foreground">Save stories for later</h1>
                                    <p className="text-muted-foreground max-w-xs mx-auto">
                                        Don't let a good story get away. Log in to bookmark your favorite branches and
                                        keep track of them here.
                                    </p>
                                </div>
                                <div className="flex gap-4">
                                    <Button asChild className="rounded-full px-8 font-bold">
                                        <Link href="/login">Log in</Link>
                                    </Button>
                                </div>
                            </div>
                        </>
                    }
                />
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
                        aria-label="Go back"
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>

                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Bookmarks</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">@{user.username}</p>
                    </div>
                </header>

                <div className="flex-1">
                    {bookmarks.length > 0 ? (
                        <>
                            {bookmarks.map(
                                (b, i) =>
                                    b.target && (
                                        <StoryCard key={b._id} story={b.target} variant="bookmarks" index={i % 10} />
                                    ),
                            )}
                            {loadingMore && <StoryCardSkeleton count={2} />}
                            {hasMore && <div ref={sentinelRef} className="h-6" />}
                        </>
                    ) : (
                        <div className="p-12 text-center space-y-4 max-w-sm mx-auto mt-10">
                            <h2 className="text-2xl font-bold text-foreground">No bookmarks yet</h2>
                            <p className="text-muted-foreground">When you bookmark stories, they'll show up here.</p>
                            <Button asChild variant="outline" className="mt-4 rounded-full border-border">
                                <Link href="/explore">Explore Stories</Link>
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}
