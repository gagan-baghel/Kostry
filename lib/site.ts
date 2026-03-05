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

export function getSiteUrl(): string {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
    if (envUrl) {
        const normalized = normalizeSiteUrl(envUrl);
        if (normalized) {
            return normalized;
        }
    }
    const vercelUrl = process.env.VERCEL_URL;
    if (vercelUrl) {
        const normalized = normalizeSiteUrl(vercelUrl);
        return normalized.replace(/\/+$/, '');
    }
    if (process.env.NODE_ENV === 'production') {
        return 'https://www.kostry.in';
    }
    return 'http://localhost:3000';
}

export function withSiteUrl(path: string): string {
    if (!path.startsWith('/')) {
        return `${getSiteUrl()}/${path}`;
    }
    return `${getSiteUrl()}${path}`;
}
