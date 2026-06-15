import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * Drives the real checkRateLimit through its Redis branch using an in-memory
 * fake that implements the INCR / PEXPIRE / PTTL semantics we rely on. This
 * pins the fixed-window correctness (allow up to limit, then block) and per-IP
 * isolation without needing a live Upstash instance.
 */

type Entry = { count: number; expireAt: number };
const store = new Map<string, Entry>();

const fakeRedis = {
    async incr(key: string) {
        const existing = store.get(key);
        if (!existing || Date.now() > existing.expireAt) {
            store.set(key, { count: 1, expireAt: Number.POSITIVE_INFINITY });
            return 1;
        }
        existing.count += 1;
        return existing.count;
    },
    async pexpire(key: string, ms: number) {
        const existing = store.get(key);
        if (existing) existing.expireAt = Date.now() + ms;
        return 1;
    },
    async pttl(key: string) {
        const existing = store.get(key);
        if (!existing) return -2;
        if (existing.expireAt === Number.POSITIVE_INFINITY) return -1;
        return Math.max(0, existing.expireAt - Date.now());
    },
};

vi.mock('@/lib/redis', () => ({
    getRedis: () => fakeRedis,
    isRedisEnabled: () => true,
}));

import { checkRateLimit } from '@/lib/rate-limit';

function req(ip: string) {
    return { headers: new Headers({ 'x-real-ip': ip }) } as unknown as Parameters<typeof checkRateLimit>[0];
}

describe('checkRateLimit (Redis fixed-window)', () => {
    beforeEach(() => {
        store.clear();
        delete process.env.RATE_LIMIT_DISABLED;
        delete process.env.RATE_LIMIT_STORE;
    });

    it('allows up to the limit, then blocks further requests', async () => {
        const config = { key: 'unit-test', limit: 3, windowMs: 60_000 };

        const r1 = await checkRateLimit(req('1.1.1.1'), config);
        expect(r1.allowed).toBe(true);
        expect(r1.remaining).toBe(2);

        const r2 = await checkRateLimit(req('1.1.1.1'), config);
        expect(r2.allowed).toBe(true);
        expect(r2.remaining).toBe(1);

        const r3 = await checkRateLimit(req('1.1.1.1'), config);
        expect(r3.allowed).toBe(true);
        expect(r3.remaining).toBe(0);

        const r4 = await checkRateLimit(req('1.1.1.1'), config);
        expect(r4.allowed).toBe(false);
        expect(r4.remaining).toBe(0);
    });

    it('keeps a separate counter per client IP', async () => {
        const config = { key: 'unit-test', limit: 1, windowMs: 60_000 };

        expect((await checkRateLimit(req('2.2.2.2'), config)).allowed).toBe(true);
        expect((await checkRateLimit(req('2.2.2.2'), config)).allowed).toBe(false);
        // Different IP gets its own fresh window.
        expect((await checkRateLimit(req('3.3.3.3'), config)).allowed).toBe(true);
    });

    it('sets a TTL so resetAt is within the window', async () => {
        const config = { key: 'unit-test', limit: 5, windowMs: 30_000 };
        const before = Date.now();
        const result = await checkRateLimit(req('4.4.4.4'), config);
        expect(result.resetAt).toBeGreaterThan(before);
        expect(result.resetAt).toBeLessThanOrEqual(before + config.windowMs + 50);
    });
});
