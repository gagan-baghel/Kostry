import { NextRequest, NextResponse } from 'next/server';
import { isIP } from 'node:net';
import connectDB from '@/lib/mongodb';
import RateLimit from '@/lib/models/RateLimit';
import { getRedis } from '@/lib/redis';
import type { Redis } from '@upstash/redis';

type RateLimitConfig = {
    key: string;
    limit: number;
    windowMs: number;
};

type RateLimitState = {
    count: number;
    resetAt: number;
};

type RateLimitResult = {
    allowed: boolean;
    remaining: number;
    resetAt: number;
};

type RateLimitStore = Map<string, RateLimitState>;

function getStore(): RateLimitStore {
    const globalAny = globalThis as typeof globalThis & { __rateLimitStore?: RateLimitStore };
    if (!globalAny.__rateLimitStore) {
        globalAny.__rateLimitStore = new Map();
    }
    return globalAny.__rateLimitStore;
}

export function getClientIp(request: NextRequest): string {
    const normalizeIp = (value: string | null): string | null => {
        if (!value) return null;
        const ip = value.trim();
        return isIP(ip) ? ip : null;
    };

    // Prefer provider-set headers before generic proxy headers.
    const providerIp =
        normalizeIp(request.headers.get('x-vercel-forwarded-for')) ||
        normalizeIp(request.headers.get('cf-connecting-ip')) ||
        normalizeIp(request.headers.get('x-real-ip'));
    if (providerIp) return providerIp;

    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
        const candidates = forwardedFor.split(',').map(part => part.trim()).filter(Boolean);
        // Use right-most hop to reduce spoofing from client-prepended values.
        for (let idx = candidates.length - 1; idx >= 0; idx -= 1) {
            const candidate = normalizeIp(candidates[idx]);
            if (candidate) return candidate;
        }
    }

    return 'unknown';
}

function checkRateLimitMemory(request: NextRequest, config: RateLimitConfig): RateLimitResult {
    const store = getStore();
    const ip = getClientIp(request);
    const now = Date.now();
    const key = `${config.key}:${ip}`;

    const existing = store.get(key);
    if (!existing || now >= existing.resetAt) {
        const resetAt = now + config.windowMs;
        store.set(key, { count: 1, resetAt });
        return { allowed: true, remaining: config.limit - 1, resetAt };
    }

    if (existing.count >= config.limit) {
        return { allowed: false, remaining: 0, resetAt: existing.resetAt };
    }

    existing.count += 1;
    store.set(key, existing);
    return { allowed: true, remaining: Math.max(0, config.limit - existing.count), resetAt: existing.resetAt };
}

async function checkRateLimitRedis(
    redis: Redis,
    request: NextRequest,
    config: RateLimitConfig
): Promise<RateLimitResult> {
    const ip = getClientIp(request);
    const key = `ratelimit:${config.key}:${ip}`;
    const now = Date.now();

    // Fixed-window counter shared across all serverless instances. INCR is
    // atomic, so concurrent requests can't race past the limit; the TTL is set
    // only when the window is created (count === 1) so it expires windowMs after
    // its first hit — matching the Mongo path's resetAt semantics.
    const count = await redis.incr(key);

    let ttlMs = config.windowMs;
    if (count === 1) {
        await redis.pexpire(key, config.windowMs);
    } else {
        const pttl = await redis.pttl(key);
        if (pttl > 0) {
            ttlMs = pttl;
        } else {
            // Counter exists without a TTL (e.g. an interrupted first request);
            // repair it so the window can't get stuck.
            await redis.pexpire(key, config.windowMs);
        }
    }

    const resetAt = now + ttlMs;
    if (count > config.limit) {
        return { allowed: false, remaining: 0, resetAt };
    }
    return { allowed: true, remaining: Math.max(0, config.limit - count), resetAt };
}

export async function checkRateLimit(request: NextRequest, config: RateLimitConfig): Promise<RateLimitResult> {
    // Escape hatch for automated test runs where many requests share a single
    // client IP and would otherwise trip per-IP limits. Never enabled in prod.
    if (process.env.RATE_LIMIT_DISABLED === '1' && process.env.NODE_ENV !== 'production') {
        return { allowed: true, remaining: config.limit, resetAt: Date.now() + config.windowMs };
    }

    if (process.env.RATE_LIMIT_STORE === 'memory') {
        return checkRateLimitMemory(request, config);
    }

    // Prefer Redis when configured: a single shared counter across all
    // serverless instances (the in-memory Map is per-instance, and the Mongo
    // path writes on every request). Fall back to Mongo if Redis errors.
    const redis = getRedis();
    if (redis) {
        try {
            return await checkRateLimitRedis(redis, request, config);
        } catch (error) {
            console.error('Redis rate limit failed, falling back to Mongo:', error);
        }
    }

    await connectDB();

    const ip = getClientIp(request);
    const now = new Date();
    const resetAt = new Date(now.getTime() + config.windowMs);
    const expiresAt = new Date(resetAt.getTime());
    const key = `${config.key}:${ip}`;

    const resetDoc = await RateLimit.findOneAndUpdate(
        { key, resetAt: { $lte: now } },
        { $set: { count: 1, resetAt, expiresAt } },
        { returnDocument: 'after' }
    );

    if (resetDoc) {
        return { allowed: true, remaining: config.limit - 1, resetAt: resetAt.getTime() };
    }

    const incremented = await RateLimit.findOneAndUpdate(
        { key, resetAt: { $gt: now }, count: { $lt: config.limit } },
        { $inc: { count: 1 } },
        { returnDocument: 'after' }
    );

    if (incremented) {
        return {
            allowed: true,
            remaining: Math.max(0, config.limit - incremented.count),
            resetAt: incremented.resetAt.getTime(),
        };
    }

    let existing = await RateLimit.findOne({ key }).lean();
    if (!existing) {
        try {
            await RateLimit.create({ key, count: 1, resetAt, expiresAt });
            return { allowed: true, remaining: config.limit - 1, resetAt: resetAt.getTime() };
        } catch (error: any) {
            if (error?.code !== 11000) {
                throw error;
            }
            // Another request created the record; increment if still within window/limit.
            const raced = await RateLimit.findOneAndUpdate(
                { key, resetAt: { $gt: now }, count: { $lt: config.limit } },
                { $inc: { count: 1 } },
                { returnDocument: 'after' }
            );
            if (raced) {
                return {
                    allowed: true,
                    remaining: Math.max(0, config.limit - raced.count),
                    resetAt: raced.resetAt.getTime(),
                };
            }
            existing = await RateLimit.findOne({ key }).lean();
        }
    }

    if (!existing) {
        try {
            await RateLimit.create({ key, count: 1, resetAt, expiresAt });
        } catch {
            // Best effort: avoid failing the request if another race occurs.
        }
        return { allowed: true, remaining: config.limit - 1, resetAt: resetAt.getTime() };
    }

    return { allowed: false, remaining: 0, resetAt: existing.resetAt.getTime() };
}

/**
 * Rate-limit guard: returns a ready 429 response when the caller is over the
 * limit, or `null` to continue.
 *
 * This is now the only way a route rate-limits. The eight-line "check, compute
 * Retry-After, build the 429" block used to be copy-pasted across every
 * handler; all of those copies have been folded into this one, so the retry
 * hint and the response shape are defined once. `checkRateLimit` remains
 * exported for a caller that needs the raw counters, but a route wanting the
 * standard behaviour should use this.
 */
export async function rateLimitGuard(
    request: NextRequest,
    config: RateLimitConfig,
    message: string
): Promise<NextResponse | null> {
    const rate = await checkRateLimit(request, config);
    if (rate.allowed) {
        return null;
    }

    const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
    return NextResponse.json(
        { error: message },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
}
