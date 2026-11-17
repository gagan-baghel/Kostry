import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * getSiteUrl feeds every canonical link, og:url and sitemap entry, so getting
 * the precedence wrong is invisible locally and wrong on every shared link.
 * It shipped with exactly that bug: VERCEL_URL (the per-deployment hostname)
 * was preferred over the branded domain in production, so production advertised
 * kostry.vercel.app.
 */
const ENV_KEYS = ['NEXT_PUBLIC_SITE_URL', 'SITE_URL', 'VERCEL_URL', 'VERCEL_ENV', 'NODE_ENV'] as const;

let saved: Partial<Record<string, string | undefined>> = {};

async function siteUrl(env: Partial<Record<string, string>>) {
    for (const key of ENV_KEYS) delete process.env[key];
    Object.assign(process.env, env);
    vi.resetModules();
    const { getSiteUrl } = await import('@/lib/site');
    return getSiteUrl();
}

beforeEach(() => {
    saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
});

afterEach(() => {
    for (const key of ENV_KEYS) delete process.env[key];
    Object.assign(process.env, saved);
});

describe('getSiteUrl', () => {
    it('uses the branded domain on a Vercel production deploy, not VERCEL_URL', async () => {
        // The regression: Vercel always sets VERCEL_URL, so this branch is what
        // production actually hits when NEXT_PUBLIC_SITE_URL is unset.
        expect(await siteUrl({ VERCEL_ENV: 'production', VERCEL_URL: 'kostry.vercel.app' })).toBe(
            'https://www.kostry.in',
        );
    });

    it('still self-references on preview deploys', async () => {
        expect(await siteUrl({ VERCEL_ENV: 'preview', VERCEL_URL: 'kostry-abc123.vercel.app' })).toBe(
            'https://kostry-abc123.vercel.app',
        );
    });

    it('lets an explicit NEXT_PUBLIC_SITE_URL win everywhere', async () => {
        expect(
            await siteUrl({
                NEXT_PUBLIC_SITE_URL: 'https://www.kostry.in',
                VERCEL_ENV: 'production',
                VERCEL_URL: 'kostry.vercel.app',
            }),
        ).toBe('https://www.kostry.in');
    });

    it('falls back to localhost in development', async () => {
        expect(await siteUrl({})).toBe('http://localhost:3000');
    });
});
