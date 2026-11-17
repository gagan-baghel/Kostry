import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, GitBranch } from 'lucide-react';
import { DEFAULT_OG_IMAGE, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { collectionGraph } from '@/lib/seo/schema';
import { getGenres, getStoriesByGenre } from '@/lib/services/CatalogQueryService';

export const revalidate = 900;

type Props = { params: Promise<{ genre: string }> };

/** Pre-render the known genre hubs so crawlers hit a static response. */
export async function generateStaticParams() {
    try {
        const genres = await getGenres();
        return genres.map((genre) => ({ genre: genre.slug }));
    } catch {
        return [];
    }
}

function describe(genre: string, count: number): string {
    const noun = count === 1 ? 'story' : 'stories';
    return `${count} branching ${genre.toLowerCase()} ${noun} on Kostry, where readers write competing continuations and the author decides which becomes canon. Follow the canonical mainline or take an alternate path.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { genre: slug } = await params;
    const data = await getStoriesByGenre(slug).catch(() => null);

    if (!data) {
        return { title: 'Genre not found — Kostry', robots: { index: false, follow: false } };
    }

    const title = `${data.genre} branching stories — Kostry`;
    const description = describe(data.genre, data.stories.length);
    const canonical = withSiteUrl(`/genres/${slug}`);

    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            type: 'website',
            siteName: 'Kostry',
            images: [DEFAULT_OG_IMAGE],
        },
        twitter: { card: 'summary_large_image', title, description },
    };
}

export default async function GenrePage({ params }: Props) {
    const { genre: slug } = await params;
    const data = await getStoriesByGenre(slug).catch(() => null);

    if (!data) {
        notFound();
    }

    const { genre, stories } = data;

    const jsonLd = collectionGraph({
        name: `${genre} branching stories`,
        description: describe(genre, stories.length),
        path: `/genres/${slug}`,
        items: stories.map((story) => ({ title: story.title, slug: story.slug || story._id })),
        trail: [
            { name: 'Home', path: '/' },
            { name: 'Genres', path: '/genres' },
            { name: genre, path: `/genres/${slug}` },
        ],
    });

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4">
                    <Button asChild variant="ghost" size="icon" className="rounded-full h-8 w-8 sm:h-9 sm:w-9">
                        <Link href="/genres" aria-label="Back to genres">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                    <div className="flex-1 min-w-0">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight truncate">
                            {genre}
                        </h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">
                            {stories.length} branching {stories.length === 1 ? 'story' : 'stories'}
                        </p>
                    </div>
                </header>

                <div className="p-3 sm:p-6 space-y-4">
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
                        {describe(genre, stories.length)}
                    </p>

                    <div className="space-y-2 sm:space-y-3">
                        {stories.map((story) => {
                            const storyPath = `/stories/${story.slug || story._id}`;
                            const branches = story.stats?.totalBranches || 0;
                            return (
                                <article
                                    key={story._id}
                                    className="group rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/50 transition-all p-3 sm:p-5"
                                >
                                    <Link href={storyPath} className="block space-y-1.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[9px] sm:text-[10px] uppercase tracking-wider font-black">
                                                {story.genre}
                                            </span>
                                            {(story.tags || []).slice(0, 3).map((tag: string) => (
                                                <span
                                                    key={tag}
                                                    className="px-1.5 py-0.5 rounded-full bg-card border border-border text-muted-foreground text-[9px] sm:text-[10px] uppercase tracking-wider font-bold"
                                                >
                                                    #{tag}
                                                </span>
                                            ))}
                                        </div>
                                        <h2 className="text-sm sm:text-lg font-black text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                            {story.title}
                                        </h2>
                                        <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                                            {story.description}
                                        </p>
                                        <div className="flex items-center gap-3 text-[10px] sm:text-xs text-muted-foreground pt-0.5">
                                            <span>
                                                by{' '}
                                                <span className="text-foreground font-bold">
                                                    {story.author?.displayName || 'Anonymous'}
                                                </span>
                                            </span>
                                            <span>{story.stats?.totalReads ?? 0} reads</span>
                                            {branches > 0 && (
                                                <span className="flex items-center gap-1">
                                                    <GitBranch className="h-3 w-3" />
                                                    {branches} {branches === 1 ? 'path' : 'paths'}
                                                </span>
                                            )}
                                        </div>
                                    </Link>
                                </article>
                            );
                        })}

                        {stories.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-16 border border-dashed border-border rounded-2xl bg-card/10">
                                <p className="text-sm text-muted-foreground">No stories in this genre yet.</p>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                        <Button asChild variant="outline" size="sm" className="rounded-full">
                            <Link href="/genres">All genres</Link>
                        </Button>
                        <Button asChild variant="ghost" size="sm" className="rounded-full">
                            <Link href="/how-it-works">How branching works</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
