import type { Metadata } from 'next';
import Link from 'next/link';
import UniverseClient from './UniverseClient';
import { getPublicStory } from '@/lib/services/StoryQueryService';
import { getPublicUniverse } from '@/lib/services/ChapterQueryService';
import { storyOgImage, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { breadcrumbNode, storyEntityId, chapterEntityId, WEBSITE_ID } from '@/lib/seo/schema';

type UniverseChapter = NonNullable<Awaited<ReturnType<typeof getPublicUniverse>>>['chapters'][number];

export const revalidate = 900;

// No paths are built ahead of time; each story is rendered on first visit and
// then served from cache (ISR) until `revalidate` or a write purges it. Without
// this the route rendered on every request, which also stopped <Link> from
// prefetching it — so every click waited on a full server render.
export async function generateStaticParams() {
    return [];
}

type UniversePageProps = {
    params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: UniversePageProps): Promise<Metadata> {
    const { slug } = await params;
    const [story, universe] = await Promise.all([
        getPublicStory(slug),
        getPublicUniverse(slug).catch(() => null),
    ]);

    if (!story) {
        return {
            title: 'Universe not found — Kostry',
            robots: { index: false, follow: false },
        };
    }

    const canonicalCount = universe?.chapters.filter((c) => c.branchType === 'canonical').length ?? 0;
    const alternateCount = universe?.chapters.filter((c) => c.branchType === 'fanfiction').length ?? 0;

    const title = `${story.title} — branch map | Kostry`;
    const description = alternateCount > 0
        ? `The complete branch map of "${story.title}": ${canonicalCount} canonical mainline chapters and ${alternateCount} alternate paths written by readers. See every way this story can go.`
        : `The complete branch map of "${story.title}": ${canonicalCount} chapters and every path through them. Any reader can write the next branch.`;
    const canonical = withSiteUrl(`/stories/${story.slug || slug}/universe`);

    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            type: 'article',
            siteName: 'Kostry',
            images: story.coverImage
                ? [{ url: story.coverImage }]
                : [storyOgImage(story.slug || slug, story.title)],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: story.coverImage ? [story.coverImage] : undefined,
        },
    };
}

/**
 * The branch map, server-rendered.
 *
 * This page previously mounted a client component that fetched after hydration
 * and started in a loading state, so the served HTML was a skeleton — a title,
 * a description, and no graph. The branching structure is the entire reason
 * Kostry is not a worse linear story site, it exists in the database, it is one
 * query away, and it was expressed to machines nowhere: not in HTML, not in
 * structured data, not in a feed.
 *
 * Two things fix that. The interactive map now receives its data as props, so
 * it renders real content on the server. And the full path index below it is a
 * plain server-rendered list of every chapter — genuinely useful to a reader
 * who wants the whole story at a glance, and the surface that guarantees every
 * branch URL is crawlable without executing JavaScript.
 */
export default async function StoryUniversePage({ params }: UniversePageProps) {
    const { slug } = await params;
    const universe = await getPublicUniverse(slug).catch(() => null);

    if (!universe) {
        // Drafts and author-only views still work; the client fetches with the
        // session cookie the same way it always did.
        return <UniverseClient />;
    }

    const { story, chapters } = universe;
    const canonical = chapters.filter((chapter) => chapter.branchType === 'canonical');
    const alternate = chapters.filter((chapter) => chapter.branchType === 'fanfiction');
    const storySlug = story.slug || slug;

    const stats = {
        total: chapters.length,
        canonical: canonical.length,
        fanfiction: alternate.length,
        pending: 0,
    };

    const chapterUrl = (chapter: UniverseChapter) =>
        `/stories/${storySlug}/chapters/${chapter.slug || chapter._id}`;

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'CollectionPage',
                '@id': `${withSiteUrl(`/stories/${storySlug}/universe`)}#branchmap`,
                url: withSiteUrl(`/stories/${storySlug}/universe`),
                name: `${story.title} — branch map`,
                description: `Every published path through "${story.title}": ${canonical.length} canonical chapters and ${alternate.length} alternate branches written by readers.`,
                isPartOf: { '@id': WEBSITE_ID() },
                about: { '@id': storyEntityId(storySlug) },
                mainEntity: {
                    '@type': 'ItemList',
                    numberOfItems: chapters.length,
                    itemListElement: chapters.map((chapter, index) => ({
                        '@type': 'ListItem',
                        position: index + 1,
                        name: `${chapter.chapterNumber} — ${chapter.title}`,
                        url: withSiteUrl(chapterUrl(chapter)),
                        item: { '@id': chapterEntityId(storySlug, chapter.slug || chapter._id) },
                    })),
                },
            },
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'Stories', path: '/explore' },
                { name: story.title, path: `/stories/${storySlug}` },
                { name: 'Branch map', path: `/stories/${storySlug}/universe` },
            ]),
        ],
    };

    const PathList = ({ items, label }: { items: UniverseChapter[]; label: string }) => (
        <div className="space-y-2">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-muted-foreground">
                {label} ({items.length})
            </h3>
            <ol className="space-y-1.5">
                {items.map((chapter) => (
                    <li key={chapter._id}>
                        <Link
                            href={chapterUrl(chapter)}
                            className="group flex items-baseline gap-2 rounded-lg border border-border bg-card/20 hover:bg-card/50 hover:border-primary/40 transition-all px-3 py-2"
                        >
                            <span className="font-mono text-[10px] sm:text-xs text-primary font-bold flex-shrink-0">
                                {chapter.chapterNumber}
                            </span>
                            <span className="text-xs sm:text-sm text-foreground group-hover:text-primary transition-colors font-medium min-w-0 truncate">
                                {chapter.title}
                            </span>
                            <span className="text-[10px] sm:text-xs text-muted-foreground ml-auto flex-shrink-0 truncate max-w-[40%]">
                                {chapter.author?.displayName || 'Anonymous'}
                            </span>
                        </Link>
                    </li>
                ))}
            </ol>
        </div>
    );

    return (
        <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
            <UniverseClient initialChapters={chapters} initialStats={stats} />

            {/* Complete, crawlable index of every path. Rendered by the server,
                so it exists without JavaScript. */}
            <section
                aria-label={`Every path in ${story.title}`}
                className="mx-auto w-full sm:max-w-[600px] px-3 sm:px-4 pb-24 sm:pb-10 space-y-5"
            >
                <div className="space-y-1.5 pt-2">
                    <h2 className="text-base sm:text-lg font-black text-foreground">
                        Every path in “{story.title}”
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {canonical.length} canonical mainline {canonical.length === 1 ? 'chapter' : 'chapters'}
                        {alternate.length > 0
                            ? ` and ${alternate.length} alternate ${alternate.length === 1 ? 'branch' : 'branches'} written by readers.`
                            : '. No alternate branches yet — any reader can write the first one.'}{' '}
                        <Link href="/how-it-works" className="text-primary hover:underline">
                            How branching works
                        </Link>
                    </p>
                </div>

                {canonical.length > 0 && <PathList items={canonical} label="Canonical mainline" />}
                {alternate.length > 0 && <PathList items={alternate} label="Alternate branches" />}
            </section>
        </>
    );
}
