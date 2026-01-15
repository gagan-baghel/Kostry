'use client';

import { WhoToFollow } from '@/components/explore/WhoToFollow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';

import { useState, useEffect } from 'react';

export function SidebarRight() {
    const { user } = useAuth();
    const [trendingUniverses, setTrendingUniverses] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchTrending = async () => {
            try {
                const response = await fetch('/api/stories/trending');
                if (response.ok) {
                    const data = await response.json();
                    setTrendingUniverses(data.stories);
                }
            } catch (error) {
                console.error('Failed to fetch trending stories:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchTrending();
    }, []);

    return (
        <aside className="w-full flex flex-col h-screen sticky top-0 py-4 px-4 space-y-6 overflow-y-auto scrollbar-hide hidden lg:flex border-l border-border">
            {/* Search Bar - Standard X Layout has search at the top of Right Sidebar if not in header */}
            {/* But the user asked for a sticky search bar in the center col header. So I'll skip it here unless it feels better. */}

            {/* Only show WhoToFollow when user is logged in */}
            {user && <WhoToFollow />}

            <Card className="bg-card border-border shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="text-xl font-bold flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        Trending Universes
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {loading ? (
                        <div className="space-y-4 animate-pulse">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="space-y-2">
                                    <div className="h-2 w-20 bg-muted rounded" />
                                    <div className="h-4 w-full bg-muted rounded" />
                                    <div className="h-2 w-32 bg-muted rounded" />
                                </div>
                            ))}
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
}
