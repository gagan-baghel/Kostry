import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { getRedis } from '@/lib/redis';
import { readCrawlerStats } from '@/lib/seo/crawler-analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Admin-only read of the AI crawler counters collected in the proxy.
 *
 * Answers the questions that were previously unanswerable: which AI systems
 * have fetched this domain, when each was last seen, what route shapes they
 * ask for, and whether the volume is trending. Without this, every change made
 * for AI discoverability is unmeasurable — there is no way to tell a working
 * change from a coincidence.
 *
 * Gated on the admin role rather than merely being logged-in: crawl patterns
 * are competitive information, and /api/ is disallowed in robots.txt anyway.
 */
export async function GET(request: NextRequest) {
    const user = await getAuthUser(request);
    if (!user || user.role !== 'admin') {
        // 404 rather than 403 — do not confirm the endpoint exists.
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const days = Math.min(90, Math.max(1, Number(new URL(request.url).searchParams.get('days')) || 14));
    const stats = await readCrawlerStats(getRedis(), days);

    if (!stats.configured) {
        return NextResponse.json({
            configured: false,
            message:
                'Upstash Redis is not configured, so crawler visits are only written to the platform logs. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to collect counters.',
        });
    }

    const totalHits = Object.values(stats.totals).reduce((sum, count) => sum + Number(count), 0);
    const bots = Object.entries(stats.totals)
        .map(([name, hits]) => ({
            name,
            hits: Number(hits),
            lastSeen: stats.lastSeen[name] || null,
            topRoutes: Object.entries(stats.paths[name] || {})
                .map(([route, count]) => ({ route, count: Number(count) }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 10),
        }))
        .sort((a, b) => b.hits - a.hits);

    return NextResponse.json(
        {
            configured: true,
            totalHits,
            distinctCrawlers: bots.length,
            bots,
            daily: stats.daily,
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
    );
}
