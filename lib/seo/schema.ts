/**
 * JSON-LD entity graph for Kostry.
 *
 * The previous structured data was two isolated blocks — `CreativeWorkSeries`
 * on the story page, `Article` on the chapter page — with no `@id` on either.
 * Without stable identifiers a consuming system cannot tell that the two
 * documents describe related entities, so what shipped was a set of
 * disconnected assertions rather than a graph. The same author across twelve
 * chapters was twelve unrelated strings.
 *
 * Everything here emits `@id`-bearing nodes inside a single `@graph`, so a
 * crawler can resolve entities across pages: chapter -> story -> author ->
 * publisher, all by identifier rather than by guessing from a display name.
 *
 * Type choices:
 * - Story is `Book`, not `Article`. `Article` carries journalistic semantics
 *   where recency proxies for quality; fiction competes badly under recency
 *   heuristics because a good chapter does not decay.
 * - Chapter is schema.org `Chapter`, which natively carries `isPartOf` and
 *   `position` — exactly the relations this data model already stores.
 */

import { getSiteUrl, withSiteUrl } from '@/lib/site';
import { appMetadata } from '@/lib/theme/branding';
import { countWords, readingDuration } from '@/lib/utils/reading';

// ---------------------------------------------------------------------------
// Stable identifiers
// ---------------------------------------------------------------------------

export const ORGANIZATION_ID = () => `${getSiteUrl()}/#organization`;
export const WEBSITE_ID = () => `${getSiteUrl()}/#website`;

export const personId = (username: string) => withSiteUrl(`/profile/${username}`) + '#person';
export const storyEntityId = (slug: string) => withSiteUrl(`/stories/${slug}`) + '#book';
export const chapterEntityId = (storySlug: string, chapterSlug: string) =>
    withSiteUrl(`/stories/${storySlug}/chapters/${chapterSlug}`) + '#chapter';

type Author =
    | {
          username?: string | null;
          displayName?: string | null;
          avatar?: string | null;
          bio?: string | null;
          website?: string | null;
      }
    | null
    | undefined;

/**
 * An author node, or a plain name when the author is anonymized/hidden.
 *
 * `sanitizePublicAuthor` nulls the username for banned, anonymized and
 * internal accounts, and those must never receive a resolvable profile `@id` —
 * doing so would publish an entity for a person the read path deliberately
 * hides.
 */
export function authorNode(author: Author) {
    const name = author?.displayName || author?.username || 'Anonymous';
    if (!author?.username) {
        return { '@type': 'Person', name };
    }
    return {
        '@type': 'Person',
        '@id': personId(author.username),
        name,
        url: withSiteUrl(`/profile/${author.username}`),
    };
}

/** Full Person node for a profile page — the canonical definition of the entity. */
export function personNode(profile: {
    username: string;
    displayName?: string | null;
    bio?: string | null;
    avatar?: string | null;
    website?: string | null;
    createdAt?: string | Date | null;
}) {
    const sameAs =
        typeof profile.website === 'string' && /^https?:\/\//i.test(profile.website.trim())
            ? [profile.website.trim()]
            : undefined;

    return prune({
        '@type': 'Person',
        '@id': personId(profile.username),
        name: profile.displayName || profile.username,
        alternateName: profile.username,
        url: withSiteUrl(`/profile/${profile.username}`),
        description: profile.bio?.trim() || undefined,
        image: profile.avatar || undefined,
        sameAs,
        memberOf: { '@id': ORGANIZATION_ID() },
    });
}

// ---------------------------------------------------------------------------
// Site-level entities
// ---------------------------------------------------------------------------

/**
 * Emitted once in the root layout. Kostry previously appeared nowhere as a
 * typed, named entity on its own site — only as a title tag string. Since
 * "Kostry" is also an ordinary Polish/Czech word and a place name, the
 * disambiguating `description` and `applicationCategory` matter as much as the
 * name itself.
 */
export function siteEntityGraph() {
    const site = getSiteUrl();
    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Organization',
                '@id': ORGANIZATION_ID(),
                name: appMetadata.name,
                url: site,
                logo: {
                    '@type': 'ImageObject',
                    url: withSiteUrl('/icon-512.png'),
                    width: 512,
                    height: 512,
                },
                description:
                    'Kostry is a collaborative branching-fiction platform where readers write competing continuations of a story. Every chapter can fork: a mainline canonical path chosen by the story author, and alternate paths written by anyone.',
                slogan: appMetadata.tagline,
            },
            {
                '@type': 'WebSite',
                '@id': WEBSITE_ID(),
                name: appMetadata.name,
                url: site,
                description: appMetadata.description,
                inLanguage: 'en',
                publisher: { '@id': ORGANIZATION_ID() },
                potentialAction: {
                    '@type': 'SearchAction',
                    target: {
                        '@type': 'EntryPoint',
                        urlTemplate: `${site}/explore?search={search_term_string}`,
                    },
                    'query-input': 'required name=search_term_string',
                },
            },
        ],
    };
}

// ---------------------------------------------------------------------------
// Breadcrumbs
// ---------------------------------------------------------------------------

export function breadcrumbNode(trail: Array<{ name: string; path: string }>) {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: withSiteUrl(item.path),
        })),
    };
}

// ---------------------------------------------------------------------------
// Story + chapter graphs
// ---------------------------------------------------------------------------

type StoryLike = {
    _id: string;
    title: string;
    slug?: string;
    description?: string;
    genre?: string;
    tags?: string[];
    coverImage?: string;
    author?: Author;
    createdAt?: string;
    updatedAt?: string;
    stats?: { totalChapters?: number; totalBranches?: number; totalReads?: number; totalLikes?: number };
};

type ChapterLike = {
    _id: string;
    title: string;
    slug?: string;
    chapterNumber?: string;
    baseChapterNumber?: number;
    branchType?: string;
    content?: string;
    author?: Author;
    createdAt?: string;
    updatedAt?: string;
};

/**
 * Story page graph: the Book, its author, its parts, and the trail to it.
 *
 * `hasPart` is what turns a pile of chapter URLs into a declared composition —
 * it tells a retrieval system that these documents are components of one work
 * and should be understood together rather than as competing pages.
 */
export function storyGraph(story: StoryLike, chapters: ChapterLike[]) {
    const slug = story.slug || story._id;
    const storyUrl = withSiteUrl(`/stories/${slug}`);
    const totalLikes = story.stats?.totalLikes ?? 0;

    const parts = chapters.slice(0, 100).map((chapter, index) =>
        prune({
            '@type': 'Chapter',
            '@id': chapterEntityId(slug, chapter.slug || chapter._id),
            name: chapter.title,
            url: withSiteUrl(`/stories/${slug}/chapters/${chapter.slug || chapter._id}`),
            position: chapter.baseChapterNumber ?? index + 1,
            author: authorNode(chapter.author),
            datePublished: chapter.createdAt,
        }),
    );

    return {
        '@context': 'https://schema.org',
        '@graph': [
            prune({
                '@type': 'Book',
                '@id': storyEntityId(slug),
                name: story.title,
                headline: story.title,
                description: story.description,
                url: storyUrl,
                mainEntityOfPage: storyUrl,
                inLanguage: 'en',
                genre: story.genre,
                keywords: [story.genre, ...(story.tags || [])].filter(Boolean).join(', ') || undefined,
                author: authorNode(story.author),
                publisher: { '@id': ORGANIZATION_ID() },
                isPartOf: { '@id': WEBSITE_ID() },
                image: story.coverImage || undefined,
                datePublished: story.createdAt,
                dateModified: story.updatedAt || story.createdAt,
                numberOfPages: story.stats?.totalChapters || chapters.length || undefined,
                isAccessibleForFree: true,
                // The branching model has no native schema.org vocabulary. Rather
                // than invent an extension no consumer understands, the shape is
                // asserted in prose that a language model can read directly.
                abstract: branchingAbstract(story, chapters),
                hasPart: parts.length ? parts : undefined,
                interactionStatistic:
                    totalLikes > 0
                        ? {
                              '@type': 'InteractionCounter',
                              interactionType: 'https://schema.org/LikeAction',
                              userInteractionCount: totalLikes,
                          }
                        : undefined,
            }),
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'Stories', path: '/explore' },
                { name: story.title, path: `/stories/${slug}` },
            ]),
        ],
    };
}

/** Chapter page graph: the Chapter, its Book, its author, its continuations. */
export function chapterGraph(params: {
    chapter: ChapterLike & { story?: { _id?: string; title?: string; slug?: string; genre?: string } };
    storySlug: string;
    branches: ChapterLike[];
}) {
    const { chapter, storySlug, branches } = params;
    const chapterSlug = chapter.slug || chapter._id;
    const url = withSiteUrl(`/stories/${storySlug}/chapters/${chapterSlug}`);
    const words = countWords(chapter.content);
    const storyTitle = chapter.story?.title || 'Story';

    const continuations = branches.slice(0, 50).map((branch) => ({
        '@type': 'Chapter',
        '@id': chapterEntityId(storySlug, branch.slug || branch._id),
        name: branch.title,
        url: withSiteUrl(`/stories/${storySlug}/chapters/${branch.slug || branch._id}`),
    }));

    return {
        '@context': 'https://schema.org',
        '@graph': [
            prune({
                '@type': 'Chapter',
                '@id': chapterEntityId(storySlug, chapterSlug),
                name: chapter.title,
                headline: chapter.title,
                url,
                mainEntityOfPage: url,
                position: chapter.baseChapterNumber,
                inLanguage: 'en',
                genre: chapter.story?.genre,
                author: authorNode(chapter.author),
                publisher: { '@id': ORGANIZATION_ID() },
                datePublished: chapter.createdAt,
                dateModified: chapter.updatedAt || chapter.createdAt,
                wordCount: words || undefined,
                timeRequired: readingDuration(words),
                isAccessibleForFree: true,
                isPartOf: prune({
                    '@type': 'Book',
                    '@id': storyEntityId(storySlug),
                    name: storyTitle,
                    url: withSiteUrl(`/stories/${storySlug}`),
                }),
                // The fork relation, stated where a machine can read it. A
                // chapter with several continuations is the thing that makes
                // this platform structurally different from a linear reader.
                description: chapterAbstract(chapter, branches, storyTitle),
                hasPart: continuations.length ? continuations : undefined,
            }),
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'Stories', path: '/explore' },
                { name: storyTitle, path: `/stories/${storySlug}` },
                { name: chapter.title, path: `/stories/${storySlug}/chapters/${chapterSlug}` },
            ]),
        ],
    };
}

/** Profile page graph. */
export function profileGraph(profile: Parameters<typeof personNode>[0]) {
    const url = withSiteUrl(`/profile/${profile.username}`);
    return {
        '@context': 'https://schema.org',
        '@graph': [
            prune({
                '@type': 'ProfilePage',
                '@id': `${url}#profilepage`,
                url,
                mainEntity: { '@id': personId(profile.username) },
                isPartOf: { '@id': WEBSITE_ID() },
                dateCreated: toIso(profile.createdAt),
            }),
            personNode(profile),
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'Writers', path: '/explore' },
                { name: profile.displayName || profile.username, path: `/profile/${profile.username}` },
            ]),
        ],
    };
}

/** Collection page graph for genre hubs — the crawl-frontier surfaces. */
export function collectionGraph(params: {
    name: string;
    description: string;
    path: string;
    items: Array<{ title: string; slug: string }>;
    trail: Array<{ name: string; path: string }>;
}) {
    const url = withSiteUrl(params.path);
    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'CollectionPage',
                '@id': `${url}#collection`,
                url,
                name: params.name,
                description: params.description,
                isPartOf: { '@id': WEBSITE_ID() },
                mainEntity: {
                    '@type': 'ItemList',
                    numberOfItems: params.items.length,
                    itemListElement: params.items.map((item, index) => ({
                        '@type': 'ListItem',
                        position: index + 1,
                        url: withSiteUrl(`/stories/${item.slug}`),
                        name: item.title,
                    })),
                },
            },
            breadcrumbNode(params.trail),
        ],
    };
}

/** FAQ graph for the explainer pages — the citation surface. */
export function faqGraph(items: Array<{ question: string; answer: string }>) {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
    };
}

// ---------------------------------------------------------------------------
// Prose descriptions of structure
// ---------------------------------------------------------------------------

function branchingAbstract(story: StoryLike, chapters: ChapterLike[]): string {
    const canonical = chapters.filter((c) => c.branchType === 'canonical').length;
    const alternate = chapters.filter((c) => c.branchType === 'fanfiction').length;
    const parts = [
        `"${story.title}" is a branching collaborative story on Kostry.`,
        canonical > 0
            ? `It has ${canonical} chapter${canonical === 1 ? '' : 's'} on its canonical mainline path`
            : 'It has no published chapters yet',
    ];
    if (alternate > 0) {
        parts.push(
            `and ${alternate} alternate chapter${alternate === 1 ? '' : 's'} written by other readers as competing continuations`,
        );
    }
    return `${parts.join(' ')}. Any reader can write the next chapter from any existing one; the story's author decides which continuation becomes canon.`;
}

function chapterAbstract(chapter: ChapterLike, branches: ChapterLike[], storyTitle: string): string {
    const canonical = branches.filter((b) => b.branchType === 'canonical').length;
    const alternate = branches.filter((b) => b.branchType === 'fanfiction').length;
    const base =
        `Chapter ${chapter.chapterNumber || ''} of "${storyTitle}", a branching collaborative story on Kostry.`.replace(
            /\s+/g,
            ' ',
        );

    if (branches.length === 0) {
        return `${base} This path has no continuation yet — it is an open ending any reader can write from.`;
    }
    const bits: string[] = [];
    if (canonical) bits.push(`${canonical} mainline continuation${canonical === 1 ? '' : 's'}`);
    if (alternate) bits.push(`${alternate} alternate continuation${alternate === 1 ? '' : 's'}`);
    return `${base} The story forks here into ${bits.join(' and ')}.`;
}

// ---------------------------------------------------------------------------

function toIso(value?: string | Date | null): string | undefined {
    if (!value) return undefined;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Drop undefined keys so the emitted JSON-LD carries no empty properties. */
function prune<T extends Record<string, unknown>>(node: T): T {
    return Object.fromEntries(Object.entries(node).filter(([, v]) => v !== undefined && v !== null && v !== '')) as T;
}
