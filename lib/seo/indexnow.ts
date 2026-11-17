import { getSiteUrl } from '@/lib/site';
import { log } from '@/lib/log';

/**
 * IndexNow: push newly published URLs instead of waiting to be crawled.
 *
 * Everything else built for discoverability is pull-based — a crawler decides
 * when to come back, and for a young domain with little authority that
 * interval is long. IndexNow inverts it for the engines that accept it
 * (Bing, which feeds Copilot, plus Yandex and Seznam), turning "published"
 * into a notification rather than something to be noticed eventually.
 *
 * Requires no account or verification, unlike Search Console: ownership is
 * proved by serving the key at a URL on the same host.
 *
 * Best-effort by design. A failed ping must never fail the write that
 * triggered it — the sitemap remains the durable channel.
 */

const ENDPOINT = 'https://api.indexnow.org/indexnow';

export function isIndexNowEnabled(): boolean {
    return Boolean(process.env.INDEXNOW_KEY && process.env.VERCEL_ENV === 'production');
}

export function getIndexNowKey(): string | null {
    return process.env.INDEXNOW_KEY?.trim() || null;
}

/**
 * Notify IndexNow that these URLs changed.
 *
 * Call inside `after()` so it runs once the response has been sent — pinging
 * inline would add a third-party round trip to every publish.
 */
export async function pingIndexNow(paths: string[]): Promise<void> {
    const key = getIndexNowKey();
    if (!key || !isIndexNowEnabled()) return;

    const unique = Array.from(new Set(paths.filter(Boolean)));
    if (unique.length === 0) return;

    const siteUrl = getSiteUrl();
    let host: string;
    try {
        host = new URL(siteUrl).host;
    } catch {
        return;
    }

    const urlList = unique.map((path) =>
        path.startsWith('http') ? path : `${siteUrl}${path.startsWith('/') ? path : `/${path}`}`,
    );

    try {
        const response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({
                host,
                key,
                // Ownership is proved from a fixed path rather than the
                // conventional /{key}.txt, which would need a root catch-all
                // route that shadows 404 handling for every unknown path.
                keyLocation: `${siteUrl}/indexnow-key.txt`,
                urlList,
            }),
        });

        if (!response.ok) {
            log.warn('indexnow.ping_rejected', { status: response.status, urls: urlList.length });
        }
    } catch (error) {
        log.warn('indexnow.ping_failed', { error });
    }
}
