'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { WhoToFollow, WhoToFollowSkeleton } from '@/components/explore/WhoToFollow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUniverseSkeleton } from '@/components/skeletons/TrendingUniverseSkeleton';
import { TrendingUp, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { apiFetch, isAbortError } from '@/lib/client/api';
import { readViewCache, writeViewCache } from '@/lib/client/view-cache';
import type { Story } from '@/lib/types';

/** Matches the server's 60s cache on /api/stories/trending. */
const TRENDING_CACHE_TTL_MS = 60_000;
const TRENDING_CACHE_KEY = 'trending-sidebar';

export const SidebarRight = React.memo(function SidebarRight() {
    const { user, loading: authLoading } = useAuth();
    // The sidebar remounts with every page; a recent list paints at once instead of a skeleton and a refetch.
    const [cached] = useState(() => readViewCache<Story[]>(TRENDING_CACHE_KEY, TRENDING_CACHE_TTL_MS));
    const [trendingUniverses, setTrendingUniverses] = useState<Story[]>(cached ?? []);
    const [loading, setLoading] = useState(!cached);
    const [error, setError] = useState<string | null>(null);

    const fetchTrending = useCallback(async (opts?: { signal?: AbortSignal }) => {
        try {
            setLoading(true);
            setError(null);
            const data = await apiFetch<{ stories?: Story[] }>('/api/stories/trending', { signal: opts?.signal });
            const stories = data.stories || [];
            writeViewCache(TRENDING_CACHE_KEY, stories);
            setTrendingUniverses(stories);
        } catch (error) {
            if (isAbortError(error)) return;
            console.error('Failed to fetch trending stories:', error);
            setError('Unable to load trending universes.');
        } finally {
            if (!opts?.signal?.aborted) setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (cached) return;
        const controller = new AbortController();
        fetchTrending({ signal: controller.signal });
        return () => controller.abort();
    }, [cached, fetchTrending]);

    return (
        <aside className="w-full flex flex-col h-screen sticky top-0 py-4 px-4 space-y-6 overflow-y-auto scrollbar-hide hidden lg:flex border-l border-border">
            {/* Search Bar - Standard X Layout has search at the top of Right Sidebar if not in header */}
            {/* But the user asked for a sticky search bar in the center col header. So I'll skip it here unless it feels better. */}

            <Card className="bg-card border-border shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="text-xl font-bold flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary animate-[grow-in_0.8s_var(--ease-out-expo)_0.2s_backwards]" />
                        Trending Universes
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {loading ? (
                        <TrendingUniverseSkeleton count={3} />
                    ) : error ? (
                        <div className="text-sm text-muted-foreground py-4 text-center space-y-3">
                            <div>{error}</div>
                            <button
                                className="text-primary text-sm font-medium hover:underline"
                                onClick={() => fetchTrending()}
                            >
                                Try again
                            </button>
                        </div>
                    ) : trendingUniverses.length > 0 ? (
                        trendingUniverses.map((universe, index) => (
                            <div
                                key={universe._id}
                                className="stagger-item group cursor-pointer"
                                style={{ '--i': index } as React.CSSProperties}
                            >
                                <Link href={`/stories/${universe.slug}`}>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                                        Story · Trending in {universe.genre}
                                    </p>
                                    <p className="text-base font-bold text-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-[color,translate] duration-500 ease-spring line-clamp-2">
                                        {universe.title}
                                    </p>
                                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <MessageSquare className="h-3 w-3" />
                                            {universe.stats?.totalChapters || 0} episodes
                                        </span>
                                        <span>
                                            {Math.max(
                                                0,
                                                (universe.stats?.totalBranches || 0) -
                                                    (universe.stats?.totalChapters || 0),
                                            )}{' '}
                                            contributions
                                        </span>
                                        <span>{universe.stats?.totalLikes || 0} likes</span>
                                    </div>
                                </Link>
                            </div>
                        ))
                    ) : (
                        <p className="text-sm text-muted-foreground py-4 text-center">No universes trending yet</p>
                    )}
                    <Link
                        href="/explore"
                        className="group/more inline-flex items-center gap-1 text-primary text-sm font-medium hover:underline pt-2"
                    >
                        Show more
                        <span
                            aria-hidden="true"
                            className="transition-[translate] duration-500 ease-spring group-hover/more:translate-x-1"
                        >
                            →
                        </span>
                    </Link>
                </CardContent>
            </Card>

            {/* Only show WhoToFollow when user is logged in */}
            {user ? <WhoToFollow /> : authLoading && <WhoToFollowSkeleton className="auth-in" />}

            {/* Footer Links.
                /about, /how-it-works and /genres are linked here on purpose: a
                page nothing links to is discoverable only via the sitemap, and
                these three are the entry points that teach a crawler what the
                product is and where the catalogue branches out. */}
            <div className="px-4 text-[13px] text-muted-foreground leading-relaxed space-y-1.5">
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <Link href="/about" className="hover:underline">
                        About Kostry
                    </Link>
                    <Link href="/how-it-works" className="hover:underline">
                        How branching works
                    </Link>
                    <Link href="/genres" className="hover:underline">
                        Browse by genre
                    </Link>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <Link href="/terms" className="hover:underline">
                        Terms of Service
                    </Link>
                    <Link href="/privacy" className="hover:underline">
                        Privacy Policy
                    </Link>
                    <Link href="/cookies" className="hover:underline">
                        Cookie Policy
                    </Link>
                    <span>© 2026 Kostry Corp.</span>
                </div>
            </div>
        </aside>
    );
});
