import dynamic from 'next/dynamic';
import { MainLayout } from '@/components/layout/MainLayout';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { cookies } from 'next/headers';

// PERFORMANCE: Dynamic import for client-side interactive content
const HomeContent = dynamic(() => import('@/components/home/HomeContent').then(m => ({ default: m.HomeContent })), {
    ssr: true,
    loading: () => (
        <div className="p-4">
            <div className="animate-pulse space-y-4">
                <div className="h-8 bg-muted rounded w-1/3" />
                <div className="h-32 bg-muted rounded" />
                <div className="h-32 bg-muted rounded" />
            </div>
        </div>
    )
});

export default async function HomePage() {
    // Check if user is logged in (server-side)
    const cookieStore = await cookies();
    const token = cookieStore.get('token');
    const userLoggedIn = !!token;

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border">
                    <div className="px-3 sm:px-4 py-2 sm:py-4 flex items-center justify-between">
                        <h1 className="text-lg sm:text-xl font-bold text-foreground">Home</h1>
                        <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    </div>

                    {/* Hero Section (Only if not logged in) */}
                    {!userLoggedIn && (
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
                </header>

                <HomeContent userLoggedIn={userLoggedIn} />
            </div>
        </MainLayout>
    );
}
