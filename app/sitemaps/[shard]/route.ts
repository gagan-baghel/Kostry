import { getGenres, getSitemapChapters, getSitemapStories } from '@/lib/services/CatalogQueryService';
import { getSiteUrl } from '@/lib/site';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const revalidate = 900;

type Entry = { loc: string; lastmod?: string; priority?: string };

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function toIso(value: unknown): string | undefined {
    if (!value) return undefined;
    const date = new Date(value as string);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function render(entries: Entry[]): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
    .map((entry) => {
        const parts = [`    <loc>${escapeXml(entry.loc)}</loc>`];
        if (entry.lastmod) parts.push(`    <lastmod>${entry.lastmod}</lastmod>`);
        if (entry.priority) parts.push(`    <priority>${entry.priority}</priority>`);
        return `  <url>\n${parts.join('\n')}\n  </url>`;
    })
    .join('\n')}
</urlset>`;
}

function xmlResponse(body: string) {
    return new Response(body, {
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=86400',
        },
    });
}

/**
 * One bounded, independently cacheable shard of the sitemap.
 *
 * Shard names come from the index at /sitemap.xml: `pages`, `genres`,
 * `stories-N`, `chapters-N`.
 */
export async function GET(_request: Request, context: { params: Promise<{ shard: string }> }) {
    const { shard: rawShard } = await context.params;
    const shard = rawShard.replace(/\.xml$/, '');
    const base = getSiteUrl();

    try {
        if (shard === 'pages') {
            const now = new Date().toISOString();
            return xmlResponse(
                render([
                    { loc: `${base}/`, lastmod: now, priority: '1.0' },
                    { loc: `${base}/explore`, lastmod: now, priority: '0.9' },
                    { loc: `${base}/about`, lastmod: now, priority: '0.9' },
                    { loc: `${base}/how-it-works`, lastmod: now, priority: '0.8' },
                    { loc: `${base}/genres`, lastmod: now, priority: '0.7' },
                    { loc: `${base}/terms`, priority: '0.2' },
                    { loc: `${base}/privacy`, priority: '0.2' },
                    { loc: `${base}/cookies`, priority: '0.2' },
                ]),
            );
        }

        if (shard === 'genres') {
            const genres = await getGenres();
            return xmlResponse(
                render(
                    genres.map((genre) => ({
                        loc: `${base}/genres/${genre.slug}`,
                        lastmod: toIso(genre.lastUpdated),
                        priority: '0.7',
                    })),
                ),
            );
        }

        const storyMatch = shard.match(/^stories-(\d+)$/);
        if (storyMatch) {
            const stories = await getSitemapStories(Number(storyMatch[1]));
            return xmlResponse(
                render(
                    stories.map((story) => ({
                        loc: `${base}/stories/${story.slug || story._id}`,
                        lastmod: toIso(story.updatedAt || story.createdAt),
                        priority: '0.8',
                    })),
                ),
            );
        }

        const chapterMatch = shard.match(/^chapters-(\d+)$/);
        if (chapterMatch) {
            const chapters = await getSitemapChapters(Number(chapterMatch[1]));
            return xmlResponse(
                render(
                    chapters.map((chapter) => ({
                        loc: `${base}/stories/${chapter.storySlug}/chapters/${chapter.slug || chapter._id}`,
                        lastmod: toIso(chapter.updatedAt || chapter.createdAt),
                        priority: '0.6',
                    })),
                ),
            );
        }

        return new Response('Not found', { status: 404 });
    } catch (error) {
        // Never serve a valid-but-empty shard: a crawler would treat it as a
        // deletion of every URL it used to contain.
        log.error('sitemap.shard_failed', { shard, error });
        return new Response('Sitemap shard temporarily unavailable', {
            status: 503,
            headers: { 'Retry-After': '300' },
        });
    }
}
