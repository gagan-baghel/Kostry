'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { StoryCardSkeleton } from '@/components/skeletons/StoryCardSkeleton';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

const HomeTabs = dynamic(() => import('./HomeTabs').then(m => ({ default: m.HomeTabs })), {
    ssr: false
});

const StoryList = dynamic(() => import('@/components/stories/StoryList').then(m => ({ default: m.StoryList })), {
    ssr: false,
    loading: () => (
        <div className="space-y-0">
            <StoryCardSkeleton count={3} />
        </div>
    )
});

export function HomeContent() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<'foryou' | 'following'>('foryou');
    const [heroVisible, setHeroVisible] = useState(true);

    // For You tab maps to 'trending' filter for now
    const currentFilter = activeTab === 'foryou' ? 'trending' : 'following';

    return (
        <>
            {/* Hero Section (Only if not logged in and not dismissed) */}
            {!user && heroVisible && (
                <section className="p-4 sm:p-6 border-b border-border bg-card/20 relative">
                    {/* Close button */}
                    <button
                        onClick={() => setHeroVisible(false)}
                        className="absolute top-2 right-2 p-1.5 rounded-full hover:bg-muted/50 transition-colors"
                        aria-label="Dismiss banner"
                    >
                        <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                    </button>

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

            <HomeTabs userLoggedIn={!!user} onTabChange={setActiveTab} />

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
        </>
    );
}
