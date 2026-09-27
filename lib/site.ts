function normalizeSiteUrl(raw: string): string {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) return '';

    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }

    if (trimmed.startsWith('//')) {
        return `https:${trimmed}`;
    }

    const isLocalhost = /^(localhost|127(?:\.\d{1,3}){3})(:\d+)?$/i.test(trimmed);
    return `${isLocalhost ? 'http' : 'https'}://${trimmed}`;
}

function ensureAbsoluteUrl(value: string): string {
    const normalized = normalizeSiteUrl(value);
    try {
        return new URL(normalized).origin;
    } catch {
        return '';
    }
}

export function getSiteUrl(): string {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
    if (envUrl) {
        const normalized = ensureAbsoluteUrl(envUrl);
        if (normalized) {
            return normalized;
        }
    }
    // VERCEL_URL is the per-deployment hostname (kostry.vercel.app, or a preview
    // hash). It is correct for previews and WRONG for production: it made every
    // canonical link, og:url and sitemap entry advertise the vercel.app domain
    // instead of the branded one, splitting link equity and pointing every
    // shared social preview at the wrong host. Vercel sets VERCEL_ENV, so only
    // trust VERCEL_URL when this is not the production deployment.
    if (process.env.VERCEL_ENV !== 'production') {
        const vercelUrl = process.env.VERCEL_URL;
        if (vercelUrl) {
            const normalized = ensureAbsoluteUrl(vercelUrl);
            if (normalized) {
                return normalized;
            }
        }
    }
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
        return 'https://www.kostry.in';
    }
    return 'http://localhost:3000';
}

export function withSiteUrl(path: string): string {
    const baseUrl = getSiteUrl();
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    try {
        return new URL(normalizedPath, baseUrl).toString();
    } catch {
        return new URL(normalizedPath, 'http://localhost:3000').toString();
    }
}

/**
 * Social preview cards (og:image), rendered by app/opengraph-image.tsx and
 * app/stories/[slug]/opengraph-image.tsx.
 *
 * A page that sets its own `openGraph` replaces the inherited one wholesale —
 * image included — so every such page must list a card again. Without one,
 * LinkedIn, Facebook, WhatsApp, X, Slack, Discord and the rest show a bare
 * link or no preview at all. Next copies the card into `twitter:image`, and
 * `metadataBase` makes the URLs absolute.
 */
const OG_SIZE = { width: 1200, height: 630, type: 'image/png' };

export const DEFAULT_OG_IMAGE = {
    url: '/opengraph-image',
    ...OG_SIZE,
    alt: 'Kostry — collaborative branching stories',
};

export function storyOgImage(storySlug: string, storyTitle?: string) {
    return {
        url: `/stories/${storySlug}/opengraph-image`,
        ...OG_SIZE,
        alt: storyTitle ? `${storyTitle} on Kostry` : 'Story on Kostry',
    };
}

/**
 * The inbox that legal notices, privacy requests, copyright complaints and
 * grievances go to. The site's own domain has no mail (no MX record), so this
 * is the one address every policy page and in-app contact link uses.
 */
export const CONTACT_EMAIL = 'teamkostry@gmail.com';
