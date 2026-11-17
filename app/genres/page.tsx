import type { Metadata } from 'next';
import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Library } from 'lucide-react';
import { DEFAULT_OG_IMAGE, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { breadcrumbNode, WEBSITE_ID } from '@/lib/seo/schema';
import { getGenres } from '@/lib/services/CatalogQueryService';

export const revalidate = 900;

export const metadata: Metadata = {
    title: 'Browse branching stories by genre — Kostry',
    description:
        'Every genre of collaborative branching fiction on Kostry. Pick a genre to see its published stories, follow the canonical mainline, or take one of the alternate paths readers have written.',
    alternates: { canonical: withSiteUrl('/genres') },
    openGraph: {
        title: 'Browse branching stories by genre — Kostry',
        description: 'Every genre of collaborative branching fiction on Kostry.',
        url: withSiteUrl('/genres'),
        type: 'website',
        images: [DEFAULT_OG_IMAGE],
        siteName: 'Kostry',
    },
};

/**
 * Genre index — the top of the crawl frontier.
 *
 * The Story model has always carried `genre` and `tags`, and there are compound
 * indexes supporting genre-filtered feeds, but no route ever exposed them.
 * Everything deeper than the first screen of home and explore was reachable
 * only through cursor-paginated client-side infinite scroll, which crawlers do
 * not execute — so the reachable link graph was two entry pages plus whatever
 * happened to render above the fold.
 *
 * Hub pages are also how a retrieval system learns categories: a page listing
 * every horror story is what teaches a model that Kostry is a place with horror
 * stories, a claim previously made nowhere on the site.
 */
export default async function GenresPage() {
    const genres = await getGenres().catch(() => []);

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'CollectionPage',
                '@id': `${withSiteUrl('/genres')}#collection`,
                url: withSiteUrl('/genres'),
                name: 'Branching stories by genre',
                description: metadata.description as string,
                isPartOf: { '@id': WEBSITE_ID() },
                mainEntity: {
                    '@type': 'ItemList',
                    numberOfItems: genres.length,
                    itemListElement: genres.map((genre, index) => ({
                        '@type': 'ListItem',
                        position: index + 1,
                        name: genre.genre,
                        url: withSiteUrl(`/genres/${genre.slug}`),
                    })),
                },
            },
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'Genres', path: '/genres' },
            ]),
        ],
    };

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4">
                    <Button asChild variant="ghost" size="icon" className="rounded-full h-8 w-8 sm:h-9 sm:w-9">
                        <Link href="/explore" aria-label="Back to explore">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">
                            Browse by genre
                        </h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">
                            {genres.length} {genres.length === 1 ? 'genre' : 'genres'} of branching fiction
                        </p>
                    </div>
                    <Library className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                <div className="p-3 sm:p-6 space-y-4">
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
                        Every story on Kostry branches: readers write competing continuations, and the story&apos;s
                        author decides which one becomes canon. Pick a genre to see what has been published in it.
                    </p>

                    {genres.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 border border-dashed border-border rounded-2xl bg-card/10 text-center px-4">
                            <Library className="h-9 w-9 text-muted-foreground/20 mb-3" />
                            <p className="text-sm text-muted-foreground">
                                No genres yet — the first published story creates the first one.
                            </p>
                            <Button asChild variant="outline" size="sm" className="rounded-full mt-4">
                                <Link href="/create">Start a story</Link>
                            </Button>
                        </div>
                    ) : (
                        <div className="grid gap-2 sm:gap-3 sm:grid-cols-2">
                            {genres.map((genre, index) => (
                                <Link
                                    key={genre.slug}
                                    href={`/genres/${genre.slug}`}
                                    style={{ '--i': index } as React.CSSProperties}
                                    className="stagger-item group rounded-xl border border-border bg-card/30 hover:bg-card/60 hover:border-primary/40 hover:-translate-y-0.5 transition-[background-color,border-color,translate] duration-500 ease-spring p-4"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <h2 className="text-sm sm:text-base font-black text-foreground group-hover:text-primary transition-colors truncate">
                                                {genre.genre}
                                            </h2>
                                            <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                                                {genre.count} {genre.count === 1 ? 'story' : 'stories'}
                                                {genre.totalReads > 0 && ` · ${genre.totalReads} reads`}
                                            </p>
                                        </div>
                                        <span className="text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-[color,translate] duration-500 ease-spring flex-shrink-0">
                                            →
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-2">
                        <Button asChild variant="outline" size="sm" className="rounded-full">
                            <Link href="/explore">Explore all stories</Link>
                        </Button>
                        <Button asChild variant="ghost" size="sm" className="rounded-full">
                            <Link href="/about">What is Kostry?</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
