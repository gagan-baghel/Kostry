/** Retrieval agents fetch at query time and cite; training crawlers ingest for weights. */
const CRAWLERS: Array<{ pattern: RegExp; name: string; kind: 'retrieval' | 'training' | 'search' }> = [
    // Retrieval — these send referral traffic and are the ones worth optimising for.
    { pattern: /OAI-SearchBot/i, name: 'OAI-SearchBot', kind: 'retrieval' },
    { pattern: /ChatGPT-User/i, name: 'ChatGPT-User', kind: 'retrieval' },
    { pattern: /Claude-SearchBot/i, name: 'Claude-SearchBot', kind: 'retrieval' },
    { pattern: /Claude-User/i, name: 'Claude-User', kind: 'retrieval' },
    { pattern: /Perplexity-User/i, name: 'Perplexity-User', kind: 'retrieval' },
    { pattern: /PerplexityBot/i, name: 'PerplexityBot', kind: 'retrieval' },
    { pattern: /DuckAssistBot/i, name: 'DuckAssistBot', kind: 'retrieval' },
    { pattern: /Google-Extended/i, name: 'Google-Extended', kind: 'retrieval' },
    { pattern: /Applebot-Extended/i, name: 'Applebot-Extended', kind: 'retrieval' },
    { pattern: /meta-externalagent/i, name: 'meta-externalagent', kind: 'retrieval' },

    // Training — order matters: ClaudeBot must be tested after Claude-User and
    // Claude-SearchBot, since all three contain "Claude".
    { pattern: /GPTBot/i, name: 'GPTBot', kind: 'training' },
    { pattern: /ClaudeBot|anthropic-ai/i, name: 'ClaudeBot', kind: 'training' },
    { pattern: /CCBot/i, name: 'CCBot', kind: 'training' },
    { pattern: /Amazonbot/i, name: 'Amazonbot', kind: 'training' },
    { pattern: /Bytespider/i, name: 'Bytespider', kind: 'training' },

    // Conventional search — Bingbot also feeds Copilot, so it belongs here.
    { pattern: /Googlebot/i, name: 'Googlebot', kind: 'search' },
    { pattern: /bingbot/i, name: 'Bingbot', kind: 'search' },
];

export type CrawlerHit = { name: string; kind: 'retrieval' | 'training' | 'search' };

export function identifyCrawler(userAgent: string | null): CrawlerHit | null {
    if (!userAgent) return null;
    for (const crawler of CRAWLERS) {
        if (crawler.pattern.test(userAgent)) {
            return { name: crawler.name, kind: crawler.kind };
        }
    }
    return null;
}

/**
 * Collapse a URL to its route pattern.
 *
 * Without this, `crawler:paths:*` would grow one field per crawled URL and
 * become unbounded as the corpus grows — the counters would turn into a log.
 * Route shape is also the more useful answer: "is it fetching chapters at all"
 * beats "which of these 40,000 chapters".
 */
export function normalizePath(pathname: string): string {
    if (pathname === '/') return '/';
    const segments = pathname.split('/').filter(Boolean);

    if (segments[0] === 'stories') {
        if (segments[2] === 'chapters') return '/stories/:slug/chapters/:chapterSlug';
        if (segments[2] === 'universe') return '/stories/:slug/universe';
        if (segments[2] === 'contribute') return '/stories/:slug/contribute';
        return '/stories/:slug';
    }
    if (segments[0] === 'profile') return '/profile/:username';
    if (segments[0] === 'genres') return segments.length > 1 ? '/genres/:genre' : '/genres';
    if (segments[0] === 'sitemaps') return '/sitemaps/:shard';
    if (segments[0] === 'api') return `/api/${segments.slice(1, 2).join('')}`;

    // Everything else is a fixed route (/about, /explore, /llms.txt, …).
    return `/${segments.join('/')}`;
}

export async function recordCrawlerVisit(hit: CrawlerHit, pathname: string): Promise<void> {
    if (process.env.CRAWLER_LOGGING !== '1') return;
    console.warn(JSON.stringify({ event: 'crawler', ...hit, route: normalizePath(pathname), time: new Date().toISOString() }));
}
