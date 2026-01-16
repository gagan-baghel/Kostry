'use client';

import { useState, useCallback } from 'react';

import { MainLayout } from '@/components/layout/MainLayout';
import { StoryList } from '@/components/stories/StoryList';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Sparkles, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function HomePage() {
    const { user } = useAuth();

    const [activeTab, setActiveTab] = useState<'foryou' | 'following'>('foryou');

    // PERFORMANCE: Memoize tab handlers to prevent recreation on every render
    const handleForYouClick = useCallback(() => setActiveTab('foryou'), []);
    const handleFollowingClick = useCallback(() => setActiveTab('following'), []);

    // For You tab maps to 'trending' filter for now
    const currentFilter = activeTab === 'foryou' ? 'trending' : 'following';

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border">
                    <div className="px-3 sm:px-4 py-2 sm:py-4 flex items-center justify-between">
                        <h1 className="text-lg sm:text-xl font-bold text-foreground">Home</h1>
                        <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    </div>

                    <div className="flex border-b border-border">
                        <button
                            onClick={handleForYouClick}
                            suppressHydrationWarning
                            className={`flex-1 px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-[15px] font-bold transition-colors relative group ${activeTab === 'foryou' ? 'text-foreground' : 'text-muted-foreground hover:bg-card/50'}`}
                        >
                            <span>For you</span>
                            {activeTab === 'foryou' && (
                                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 bg-primary rounded-full" />
                            )}
                        </button>
                        {/* Only show Following tab when user is logged in */}
                        {user && (
                            <button
                                onClick={handleFollowingClick}
                                suppressHydrationWarning
                                className={`flex-1 px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-[15px] font-bold transition-colors relative group ${activeTab === 'following' ? 'text-foreground' : 'text-muted-foreground hover:bg-card/50'}`}
                            >
                                Following
                                {activeTab === 'following' && (
                                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 bg-primary rounded-full" />
                                )}
                            </button>
                        )}
                    </div>
                </header>

                {/* Hero Section (Only if not logged in or as a small banner) */}
                {!user && (
                    <section className="p-4 sm:p-6 border-b border-border bg-card/20">
                        <div className="space-y-3 sm:space-y-4">
                            <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-full px-2.5 sm:px-3 py-1">
                                <Sparkles className="h-3 w-3 text-primary" />
                                <span className="text-[10px] sm:text-xs font-medium text-primary uppercase tracking-wider">Join the Universe</span>
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                                Where Stories Branch Into Infinite Universes
                            </h2>
                            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                                Every reader becomes a co-author. Create, branch, and explore stories together.
                            </p>
                            <div className="flex gap-2 sm:gap-3 pt-2">
                                <Button asChild className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-full text-sm sm:text-base">
                                    <Link href="/explore">
                                        Explore Now
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" className="border-border rounded-full font-bold text-sm sm:text-base">
                                    <Link href="/create">
                                        Start Creating
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    </section>
                )}

                {/* Feed */}
                <div className="flex-1">
                    <div className="p-3 sm:p-4 border-b border-border">
                        <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                            {activeTab === 'foryou' ? 'Trending Now' : 'From Authors You Follow'}
                        </h2>
                    </div>
                    {/* Key change forces re-render when switching tabs */}
                    <StoryList key={activeTab} filter={currentFilter} />
                </div>
            </div>
        </MainLayout>
    );
}
