import { getIndexNowKey } from '@/lib/seo/indexnow';

export const runtime = 'nodejs';
// Must read the env at request time, not build time. As a static route this
// baked in whatever INDEXNOW_KEY was during the build — so adding the variable
// afterwards left the proof serving a permanent 404, and IndexNow silently
// rejected every ping. The response is a single short string and carries a
// long s-maxage, so the CDN still absorbs the traffic.
export const dynamic = 'force-dynamic';

/**
 * IndexNow ownership proof.
 *
 * The spec's default location is `/{key}.txt`, which in the App Router would
 * need a root-level dynamic segment — and that catch-all would intercept every
 * unknown top-level path and replace the not-found page with a plain-text 404.
 * The spec allows any location on the same host as long as it is declared via
 * `keyLocation` in the ping payload, so this fixed route is used instead.
 *
 * Publishing the key is not a leak: it is a public ownership token, and its
 * only power is to authorise recrawl hints for this domain.
 */
export async function GET() {
    const key = getIndexNowKey();

    if (!key) {
        return new Response('Not found', { status: 404 });
    }

    return new Response(key, {
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, s-maxage=86400',
        },
    });
}
