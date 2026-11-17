import { describe, expect, it, vi, beforeEach } from 'vitest';

type Entry = { count: number; expireAt: number };
/** The slice of the limiter's update pipeline this fake store reads. */
type RateLimitPipeline = [
    {
        $set: {
            count: { $cond: [{ $gt: [unknown, Date] }, ...unknown[]] };
            resetAt: { $cond: [unknown, unknown, Date] };
        };
    },
];
const store = new Map<string, Entry>();
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/models/RateLimit', () => ({
    default: {
        collection: {
            findOneAndUpdate: vi.fn(async ({ key }: { key: string }, pipeline: RateLimitPipeline) => {
                const now = pipeline[0].$set.count.$cond[0].$gt[1].getTime();
                const resetAt = pipeline[0].$set.resetAt.$cond[2];
                let entry = store.get(key);
                if (!entry || entry.expireAt <= now) {
                    entry = { count: 0, expireAt: resetAt.getTime() };
                    store.set(key, entry);
                }
                entry.count += 1;
                return { count: entry.count, resetAt: new Date(entry.expireAt) };
            }),
        },
    },
}));

import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

function req(ip: string) {
    return { headers: new Headers({ 'x-real-ip': ip }) } as unknown as Parameters<typeof checkRateLimit>[0];
}

describe('checkRateLimit (Mongo fixed-window)', () => {
    beforeEach(() => {
        store.clear();
        process.env.TRUST_PROXY = '1';
        delete process.env.VERCEL;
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

    it('counts simultaneous requests in one atomic window', async () => {
        const results = await Promise.all(
            Array.from({ length: 20 }, () =>
                checkRateLimit(req('5.5.5.5'), { key: 'race', limit: 5, windowMs: 30_000 }),
            ),
        );
        expect(results.filter((result) => result.allowed)).toHaveLength(5);
        expect(store.get('race:5.5.5.5')?.expireAt).toBeLessThan(Infinity);
    });

    it('does not trust arbitrary proxy headers by default', () => {
        delete process.env.TRUST_PROXY;
        expect(getClientIp(req('6.6.6.6'))).toBe('unknown');
    });

    it('on Vercel only trusts the provider IP header', () => {
        process.env.VERCEL = '1';
        expect(getClientIp(req('6.6.6.6'))).toBe('unknown');
        expect(
            getClientIp({
                headers: new Headers({ 'x-vercel-forwarded-for': '7.7.7.7', 'x-real-ip': '6.6.6.6' }),
            } as never),
        ).toBe('7.7.7.7');
    });
});
