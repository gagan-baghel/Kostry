import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/site';

/** Private app surfaces. Never useful to any crawler, human-facing or machine. */
const PRIVATE_PATHS = ['/api/', '/login', '/signup', '/settings', '/dashboard', '/notifications', '/bookmarks'];

/**
 * Retrieval agents: they fetch at query time to answer a specific user, and
 * they cite and link back. These are the crawlers that actually send traffic,
 * so they get an explicit allow rather than inheriting the wildcard.
 */
const RETRIEVAL_AGENTS = [
    'OAI-SearchBot',      // ChatGPT search index
    'ChatGPT-User',       // ChatGPT browsing on a user's behalf
    'Claude-User',        // Claude browsing on a user's behalf
    'Claude-SearchBot',   // Claude search index
    'PerplexityBot',
    'Perplexity-User',
    'Google-Extended',    // Gemini grounding (does NOT affect Search ranking)
    'Applebot-Extended',
    'meta-externalagent',
    'DuckAssistBot',
    'Bingbot',            // also feeds Copilot
];

/**
 * Training crawlers: they ingest for model weights and may never send a
 * referral. Allowed here, deliberately — for a young platform, being present in
 * the training corpus is how a model learns the category exists at all — but
 * kept as their own group so the trade can be reversed for these without
 * touching the retrieval agents above.
 */
const TRAINING_AGENTS = ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'CCBot', 'Amazonbot', 'Bytespider'];

export default async function robots(): Promise<MetadataRoute.Robots> {
    const headerList = await headers();
    const host = headerList.get('host');
    const proto = headerList.get('x-forwarded-proto') || 'https';
    const siteUrl = host ? `${proto}://${host}` : getSiteUrl();

    // Preview / staging deploys are publicly reachable on their .vercel.app
    // hostname. Without this they served the same allow-all rules as production
    // and could be indexed, competing with the real site for the same content.
    const isProduction =
        process.env.VERCEL_ENV === 'production' ||
        (!process.env.VERCEL_ENV && process.env.NODE_ENV === 'production');

    if (!isProduction) {
        return {
            rules: [{ userAgent: '*', disallow: '/' }],
        };
    }

    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                // Drafts and unpublished stories are never linked or sitemapped,
                // and the story route 404s them for non-authors, so they are
                // already unreachable to a crawler.
                disallow: PRIVATE_PATHS,
            },
            {
                userAgent: RETRIEVAL_AGENTS,
                allow: '/',
                disallow: PRIVATE_PATHS,
            },
            {
                userAgent: TRAINING_AGENTS,
                allow: '/',
                disallow: PRIVATE_PATHS,
                // Uncached dynamic routes are expensive to serve; training
                // crawlers have no latency expectation, so slowing them costs
                // nothing and protects origin capacity for readers.
                crawlDelay: 2,
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
        host: siteUrl,
    };
}
