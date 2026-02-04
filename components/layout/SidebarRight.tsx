'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { WhoToFollow } from '@/components/explore/WhoToFollow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUniverseSkeleton } from '@/components/skeletons/TrendingUniverseSkeleton';
import { TrendingUp, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';

const TRENDING_CACHE_TTL_MS = 120000;
let trendingCache: { ts: number; data: any[] } | null = null;

// PERFORMANCE: Wrap in React.memo to prevent re-renders when props haven't changed
export const SidebarRight = React.memo(function SidebarRight() {
    const { user } = useAuth();
    const [trendingUniverses, setTrendingUniverses] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // PERFORMANCE: Memoize fetchTrending to prevent recreation on every render
    const fetchTrending = useCallback(async (opts?: { force?: boolean; signal?: AbortSignal }) => {
        const force = opts?.force === true;
        if (!force && trendingCache && Date.now() - trendingCache.ts < TRENDING_CACHE_TTL_MS) {
            setTrendingUniverses(trendingCache.data);
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            setError(null);
            const response = await fetch('/api/stories/trending', { signal: opts?.signal });
            if (response.ok) {
                const data = await response.json();
                setTrendingUniverses(data.stories || []);
                trendingCache = { ts: Date.now(), data: data.stories || [] };
            } else {
                throw new Error('Failed to fetch trending stories');
            }
        } catch (error) {
            if ((error as any)?.name === 'AbortError') return;
            console.error('Failed to fetch trending stories:', error);
            setError('Unable to load trending universes.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        if (trendingCache && Date.now() - trendingCache.ts < TRENDING_CACHE_TTL_MS) {
            setTrendingUniverses(trendingCache.data);
            setLoading(false);
        }
        fetchTrending({ signal: controller.signal });
        return () => {
            controller.abort();
        };
    }, [fetchTrending]);

    return (
        <aside className="w-full flex flex-col h-screen sticky top-0 py-4 px-4 space-y-6 overflow-y-auto scrollbar-hide hidden lg:flex border-l border-border">
            {/* Search Bar - Standard X Layout has search at the top of Right Sidebar if not in header */}
            {/* But the user asked for a sticky search bar in the center col header. So I'll skip it here unless it feels better. */}

            <Card className="bg-card border-border shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="text-xl font-bold flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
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
                                onClick={() => fetchTrending({ force: true })}
                            >
                                Try again
                            </button>
                        </div>
                    ) : trendingUniverses.length > 0 ? (
                        trendingUniverses.map((universe) => (
                            <div key={universe._id} className="group cursor-pointer">
                                <Link href={`/stories/${universe.slug}`}>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Universe · Trending in {universe.genre}</p>
                                    <p className="text-base font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                        {universe.title}
                                    </p>
                                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <MessageSquare className="h-3 w-3" />
                                            {universe.stats?.totalChapters || 0} branches
                                        </span>
                                        <span>{universe.stats?.totalLikes || 0} likes</span>
                                    </div>
                                </Link>
                            </div>
                        ))
                    ) : (
                        <p className="text-sm text-muted-foreground py-4 text-center">No universes trending yet</p>
                    )}
                    <Link href="/explore" className="block text-primary text-sm font-medium hover:underline pt-2">
                        Show more
                    </Link>
                </CardContent>
            </Card>

            {/* Only show WhoToFollow when user is logged in */}
            {user && <WhoToFollow />}

            {/* Footer Links */}
            <div className="px-4 text-[13px] text-muted-foreground leading-relaxed">
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <Link href="/terms" className="hover:underline">Terms of Service</Link>
                    <Link href="/privacy" className="hover:underline">Privacy Policy</Link>
                    <Link href="/cookies" className="hover:underline">Cookie Policy</Link>
                    <Link href="/accessibility" className="hover:underline">Accessibility</Link>
                    <Link href="/ads" className="hover:underline">Ads info</Link>
                    <span>© 2026 Kostry Corp.</span>
                </div>
            </div>
        </aside>
    );
});
