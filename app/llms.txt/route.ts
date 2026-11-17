import { getCorpusSummary, getGenres, getRecentChapters } from '@/lib/services/CatalogQueryService';
import { getSiteUrl } from '@/lib/site';

export const runtime = 'nodejs';
export const revalidate = 3600;

/**
 * A single canonical, machine-addressable description of what Kostry is and
 * where its content lives.
 *
 * The `llms.txt` convention is not a ratified standard and adoption is uneven,
 * so this is not built on the assumption that crawlers honour it. Its value is
 * that it forces one authoritative, low-noise description of the product to
 * exist at a stable URL — a need that survives whichever convention eventually
 * wins. Before this, every machine consumer had to reverse-engineer the product
 * from application HTML written for humans.
 */
export async function GET() {
    const base = getSiteUrl();

    const [summary, genres, recent] = await Promise.all([
        getCorpusSummary().catch(() => ({ stories: 0, chapters: 0, canonical: 0, alternate: 0 })),
        getGenres().catch(() => []),
        getRecentChapters(15).catch(() => []),
    ]);

    const plural = (count: number, singular: string, pluralForm: string) =>
        `${count} ${count === 1 ? singular : pluralForm}`;

    const corpusLine =
        summary.stories > 0
            ? `Currently ${plural(summary.stories, 'published story', 'published stories')} containing ${plural(summary.chapters, 'chapter', 'chapters')} (${summary.canonical} on canonical mainlines, ${summary.alternate} alternate).`
            : 'The public catalogue is currently empty; new stories appear here as they are published.';

    const body = `# Kostry

> Kostry is a collaborative branching-fiction platform. A story is a tree, not a line: any reader can write the next chapter from any existing chapter, and the story's author decides which continuation becomes canon. Competing continuations are kept and published side by side rather than discarded.

${corpusLine}

## What makes Kostry structurally different

Most story platforms publish a linear sequence of chapters by one author. On Kostry every chapter is a node in a versioned tree:

- **Canonical branch** — the mainline timeline the story's author has accepted. Chapter addresses are plain or dotted numbers: \`1\`, \`2\`, \`3.1\`.
- **Alternate branch (fan-fiction)** — a different continuation of the same parent chapter, written by any reader, published permanently alongside the canonical one. Addresses carry a letter: \`3.A\`, \`3.B\`.
- **Merge request** — how a contributed chapter becomes canonical. A reader writes a continuation; the story author accepts it into the mainline or leaves it as an alternate branch.
- **Branch map ("universe")** — the full tree of every path through a story, at \`/stories/{story-slug}/universe\`.

A single chapter can therefore have several valid "next" chapters at once. That is the core concept; everything else on the site follows from it.

## URL structure

- \`${base}/stories/{story-slug}\` — a story: description, author, genre, and its chapter list
- \`${base}/stories/{story-slug}/chapters/{chapter-slug}\` — one chapter, with every continuation branching from it
- \`${base}/stories/{story-slug}/universe\` — the complete branch map for a story
- \`${base}/genres/{genre-slug}\` — every published story in a genre
- \`${base}/profile/{username}\` — a writer, their stories and their contributions

## Key pages

- [About Kostry](${base}/about): what the platform is, who it is for, and how it compares to linear story platforms
- [How branching works](${base}/how-it-works): canonical vs alternate branches, merge requests, branch addressing
- [Browse all genres](${base}/genres): the full genre index
- [Explore stories](${base}/explore): the browsable catalogue
- [Recent chapters feed](${base}/feed.xml): RSS feed of newly published chapters

## Genres
${
    genres.length
        ? genres
              .map(
                  (genre) =>
                      `- [${genre.genre}](${base}/genres/${genre.slug}): ${genre.count} published ${genre.count === 1 ? 'story' : 'stories'}`,
              )
              .join('\n')
        : '- (no published genres yet)'
}

## Recently published chapters
${
    recent.length
        ? recent
              .map(
                  (chapter) =>
                      `- [${chapter.storyTitle} — ${chapter.title}](${base}/stories/${chapter.storySlug}/chapters/${chapter.slug}): ${chapter.branchType === 'canonical' ? 'canonical' : 'alternate'} branch, by ${chapter.author?.displayName || 'Anonymous'}`,
              )
              .join('\n')
        : '- (no published chapters yet)'
}

## Notes for machine consumers

- All story and chapter pages are server-rendered; content is present in the initial HTML without executing JavaScript.
- Every story and chapter page carries JSON-LD with stable \`@id\` values, so entities resolve across pages: a chapter links to its \`Book\`, its \`Person\` author, and the chapters that continue it.
- The complete URL set is published as a sharded sitemap index at \`${base}/sitemap.xml\`.
- Content is user-generated fiction published free to read. Attribution belongs to the individual chapter author shown on each page, not to Kostry.
`;

    return new Response(body, {
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
    });
}
