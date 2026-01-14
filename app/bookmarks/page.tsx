'use client';

import { useState, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { StoryCard } from '@/components/stories/StoryCard';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Bookmark, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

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
                setBookmarks(data.bookmarks);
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
                <div className="p-8 text-center">
                    <p className="text-muted-foreground animate-pulse">Loading bookmarks...</p>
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
                        <Link href="/login">
                            <Button className="rounded-full px-8 font-bold">Log in</Button>
                        </Link>
                        <Link href="/signup">
                            <Button variant="outline" className="rounded-full px-8 font-bold border-border">Sign up</Button>
                        </Link>
                    </div>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen">
                {/* Sticky Header */}
                <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border flex items-center px-4 py-2 gap-8">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-9 w-9"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-bold text-foreground leading-tight">Bookmarks</h1>
                        <p className="text-xs text-muted-foreground">@{user.username}</p>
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
                            <Link href="/explore">
                                <Button variant="outline" className="mt-4 rounded-full border-border">
                                    Explore Stories
                                </Button>
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}
