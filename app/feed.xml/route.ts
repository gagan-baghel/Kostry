import { getRecentChapters } from '@/lib/services/CatalogQueryService';
import { getSiteUrl } from '@/lib/site';
import { appMetadata } from '@/lib/theme/branding';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const revalidate = 900;

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function excerpt(content: string | undefined, max = 400): string {
    if (!content) return '';
    const text = content
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * RSS feed of newly published chapters.
 *
 * Freshness was previously signalled only by `lastModified` inside the sitemap,
 * which a crawler observes only if it chooses to re-fetch the sitemap. A
 * collaborative platform whose entire promise is that stories keep growing was
 * reading as static. Crawl frequency is largely a function of observed change
 * rate, so this is also a crawl-budget lever.
 */
export async function GET() {
    const base = getSiteUrl();

    let chapters: Awaited<ReturnType<typeof getRecentChapters>> = [];
    try {
        chapters = await getRecentChapters(50);
    } catch (error) {
        log.error('feed_xml.generation_failed', { error });
        return new Response('Feed temporarily unavailable', {
            status: 503,
            headers: { 'Retry-After': '300' },
        });
    }

    const lastBuild = chapters[0]?.createdAt ? new Date(chapters[0].createdAt).toUTCString() : new Date().toUTCString();

    const items = chapters.map((chapter) => {
        const url = `${base}/stories/${chapter.storySlug}/chapters/${chapter.slug}`;
        const branchLabel = chapter.branchType === 'canonical' ? 'Canonical branch' : 'Alternate branch';
        const description = `${branchLabel} · Episode ${chapter.chapterNumber} of "${chapter.storyTitle}". ${excerpt(chapter.content)}`;

        return `    <item>
      <title>${escapeXml(`${chapter.storyTitle} — ${chapter.title}`)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${new Date(chapter.createdAt).toUTCString()}</pubDate>
      <dc:creator>${escapeXml(chapter.author?.displayName || 'Anonymous')}</dc:creator>
${chapter.storyGenre ? `      <category>${escapeXml(chapter.storyGenre)}</category>\n` : ''}      <description>${escapeXml(description)}</description>
    </item>`;
    });

    const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(appMetadata.name)} — new chapters</title>
    <link>${base}</link>
    <atom:link href="${base}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Newly published chapters across every branching story on Kostry, including both canonical mainline chapters and alternate branches written by readers.</description>
    <language>en</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
${items.join('\n')}
  </channel>
</rss>`;

    return new Response(body, {
        headers: {
            'Content-Type': 'application/rss+xml; charset=utf-8',
            'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=86400',
        },
    });
}
