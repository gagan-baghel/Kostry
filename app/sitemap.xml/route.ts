import { getSitemapCounts, SITEMAP_PAGE_SIZE } from '@/lib/services/CatalogQueryService';
import { getSiteUrl } from '@/lib/site';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const revalidate = 900;

/**
 * Sitemap index.
 *
 * The previous implementation was a single document built by scanning every
 * story and every chapter (with a `populate` per chapter) on every request. It
 * had no shard limit, so past the protocol's 50,000-URL ceiling it would have
 * silently degraded — the surrounding try/catch drops back to the static routes
 * and still returns a valid 200, which is the most dangerous kind of SEO
 * failure because nothing looks broken.
 *
 * Sharding fixes both halves: each shard is bounded and independently
 * cacheable, and the index tells crawlers exactly how many there are.
 */
export async function GET() {
    const base = getSiteUrl();

    let counts = { stories: 0, chapters: 0 };
    try {
        counts = await getSitemapCounts();
    } catch (error) {
        // A DB failure must not produce an empty index that a crawler caches;
        // surface it as a 503 so the previous sitemap stays authoritative.
        log.error('sitemap.index_failed', { error });
        return new Response('Sitemap temporarily unavailable', {
            status: 503,
            headers: { 'Retry-After': '300' },
        });
    }

    const shards = ['pages', 'genres'];
    for (let page = 0; page * SITEMAP_PAGE_SIZE < Math.max(counts.stories, 1); page += 1) {
        shards.push(`stories-${page}`);
    }
    for (let page = 0; page * SITEMAP_PAGE_SIZE < counts.chapters; page += 1) {
        shards.push(`chapters-${page}`);
    }

    const lastmod = new Date().toISOString();
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${shards.map((shard) => `  <sitemap><loc>${base}/sitemaps/${shard}.xml</loc><lastmod>${lastmod}</lastmod></sitemap>`).join('\n')}
</sitemapindex>`;

    return new Response(body, {
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=86400',
        },
    });
}
