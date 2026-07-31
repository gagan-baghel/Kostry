/**
 * Observability for AI crawler traffic.
 *
 * Vercel Analytics is client-side and instruments human sessions; crawlers do
 * not execute it. That left no way to answer the questions that decide whether
 * any of the AI-discoverability work is paying off: has GPTBot ever fetched
 * this domain? Does ClaudeBot come back? Which URLs do retrieval agents ask
 * for, and do they get a 200?
 *
 * Runs from the proxy (edge runtime), so the store has to be reachable over
 * HTTP — Upstash fits, and it's already provisioned for caching and rate
 * limiting. When Redis isn't configured this degrades to a structured log line
 * rather than failing, so local dev and un-provisioned environments still see
 * the signal.
 *
 * Counters, not rows: the question is "how often and when", not "every
 * individual hit", and aggregate counters cost a fraction of the writes.
 */

import type { Redis } from '@upstash/redis';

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

const KEYS = {
    totals: 'crawler:totals',
    lastSeen: 'crawler:lastseen',
    paths: (bot: string) => `crawler:paths:${bot}`,
    daily: (day: string) => `crawler:daily:${day}`,
};

const NINETY_DAYS_SECONDS = 60 * 60 * 24 * 90;

/**
 * Record one crawler hit. Never throws — observability must not be able to
 * break a page render, and a dropped data point is cheaper than a 500.
 */
export async function recordCrawlerVisit(
    redis: Redis | null,
    hit: CrawlerHit,
    pathname: string
): Promise<void> {
    const route = normalizePath(pathname);
    const now = new Date();
    const day = now.toISOString().slice(0, 10);

    if (!redis) {
        // Still emit something greppable in the platform logs so the signal is
        // not lost entirely. Logged at warn level because this is a degraded
        // mode — the hit is visible but not counted, and nothing aggregates it.
        console.warn(`[crawler] ${hit.kind} ${hit.name} ${route} (not counted: Redis unconfigured)`);
        return;
    }

    try {
        await Promise.all([
            redis.hincrby(KEYS.totals, hit.name, 1),
            redis.hset(KEYS.lastSeen, { [hit.name]: now.toISOString() }),
            redis.hincrby(KEYS.paths(hit.name), route, 1),
            redis.hincrby(KEYS.daily(day), hit.name, 1),
        ]);
        // Daily buckets are the only unbounded key family, so they expire.
        await redis.expire(KEYS.daily(day), NINETY_DAYS_SECONDS);
    } catch (error) {
        console.error('recordCrawlerVisit failed (non-blocking):', error);
    }
}

export type CrawlerStats = {
    configured: boolean;
    totals: Record<string, number>;
    lastSeen: Record<string, string>;
    paths: Record<string, Record<string, number>>;
    daily: Record<string, Record<string, number>>;
};

/** Read the counters back for the stats endpoint. */
export async function readCrawlerStats(redis: Redis | null, days = 14): Promise<CrawlerStats> {
    if (!redis) {
        return { configured: false, totals: {}, lastSeen: {}, paths: {}, daily: {} };
    }

    const totals = (await redis.hgetall<Record<string, number>>(KEYS.totals)) || {};
    const lastSeen = (await redis.hgetall<Record<string, string>>(KEYS.lastSeen)) || {};

    const paths: Record<string, Record<string, number>> = {};
    for (const bot of Object.keys(totals)) {
        paths[bot] = (await redis.hgetall<Record<string, number>>(KEYS.paths(bot))) || {};
    }

    const daily: Record<string, Record<string, number>> = {};
    for (let offset = 0; offset < days; offset += 1) {
        const date = new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
        const bucket = await redis.hgetall<Record<string, number>>(KEYS.daily(date));
        if (bucket && Object.keys(bucket).length > 0) {
            daily[date] = bucket;
        }
    }

    return { configured: true, totals, lastSeen, paths, daily };
}
