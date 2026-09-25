'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Sparkles, X, Feather } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Story } from '@/lib/types';
import { cn } from '@/lib/utils';
// Static, not next/dynamic: both are above the fold on the home page, so
// splitting them out only delayed hydration. While their chunks loaded, any
// context update (the session check) forced React to throw away the
// server-rendered page and flash the loading skeleton back over it.
import { HomeTabs } from './HomeTabs';
import { StoryList } from '@/components/stories/StoryList';

interface HomeContentProps {
    initialStories?: Story[];
    initialCursor?: string | null;
}

export function HomeContent({ initialStories, initialCursor }: HomeContentProps) {
    const { user, loading } = useAuth();
    // Session check still in flight: render signed-in and signed-out variants
    // and let the pre-paint hint pick (globals.css), instead of guessing
    // "signed out" and flashing the hero at a signed-in reader.
    const authPending = loading && !user;
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'foryou' | 'following'>('foryou');
    const [heroVisible, setHeroVisible] = useState(true);

    return (
        <>
            {/* Always-present page heading for assistive tech / SEO. The visual
                hero below is a dismissible <h2>, so the feed would otherwise have
                no <h1> at all. */}
            <h1 className="sr-only">Home — discover and branch stories on Kostry</h1>

            {/* Hero Section (Only if not logged in and not dismissed) */}
            {!user && heroVisible && (
                <section className={cn("p-4 sm:p-6 border-b border-border bg-card/20 relative", authPending && 'auth-out')}>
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

            <HomeTabs userLoggedIn={!!user} authPending={authPending} onTabChange={setActiveTab} />

            {/* Composer */}
            {(user || authPending) && (
                <div className={cn("p-3 sm:p-4 border-b border-border", authPending && 'auth-in')}>
                    <div
                        className="rounded-2xl border border-border bg-card/30 p-3 sm:p-4 cursor-pointer transition-colors hover:bg-card/50"
                        role="button"
                        tabIndex={0}
                        onClick={() => router.push('/create')}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                router.push('/create');
                            }
                        }}
                        aria-label="Create a new story branch"
                    >
                        <div className="flex gap-3">
                            <div className="shrink-0">
                                <div className="h-10 w-10 rounded-full border border-primary/20 bg-primary/10 flex items-center justify-center text-sm font-black text-primary">
                                    {user ? (user.displayName?.charAt(0) || user.username?.charAt(0) || 'U') : ''}
                                </div>
                            </div>
                            <div className="flex-1">
                                <div className="text-sm sm:text-base text-muted-foreground mb-3">
                                    What’s your next story branch?
                                </div>
                                <div className="flex items-center justify-between">
                                    <div className="text-[10px] sm:text-xs text-muted-foreground">
                                        Start with a title and a hook.
                                    </div>
                                    <Button asChild className="h-8 sm:h-9 rounded-full font-bold text-xs sm:text-sm px-4">
                                        <Link href="/create">
                                            <Feather className="h-3.5 w-3.5 mr-1.5" />
                                            Create
                                        </Link>
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Feed */}
            <div className="flex-1">
                <div className="px-3 sm:px-4 py-3 border-b border-border bg-card/20">
                    <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
                        {activeTab !== 'foryou' ? 'From Authors You Follow' : authPending ? (
                            <>
                                <span className="auth-out">Popular right now</span>
                                <span className="auth-in">Picked for you</span>
                            </>
                        ) : user ? 'Picked for you' : 'Popular right now'}
                    </h2>
                </div>
                <div className={activeTab === 'foryou' ? 'block' : 'hidden'}>
                    <StoryList
                        filter="foryou"
                        limit={6}
                        initialStories={initialStories}
                        initialCursor={initialCursor}
                    />
                </div>
                <div className={activeTab === 'following' ? 'block' : 'hidden'}>
                    <StoryList
                        filter="following"
                        limit={6}
                    />
                </div>
            </div>
        </>
    );
}
