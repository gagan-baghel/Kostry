export function getSiteUrl(): string {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
    if (envUrl) {
        return envUrl.replace(/\/+$/, '');
    }
    const vercelUrl = process.env.VERCEL_URL;
    if (vercelUrl) {
        const normalized = vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`;
        return normalized.replace(/\/+$/, '');
    }
    return 'http://localhost:3000';
}

export function withSiteUrl(path: string): string {
    if (!path.startsWith('/')) {
        return `${getSiteUrl()}/${path}`;
    }
    return `${getSiteUrl()}${path}`;
}
