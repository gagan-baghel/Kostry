import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/site';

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
                disallow: ['/api/', '/login', '/signup', '/settings', '/dashboard', '/notifications', '/bookmarks'],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
        host: siteUrl,
    };
}
