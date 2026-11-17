import { NextRequest, NextResponse } from 'next/server';
import { isIP } from 'node:net';
import connectDB from '@/lib/mongodb';
import RateLimit from '@/lib/models/RateLimit';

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

    if (process.env.VERCEL === '1') {
        return normalizeIp(request.headers.get('x-vercel-forwarded-for')) || 'unknown';
    }
    if (process.env.TRUST_PROXY !== '1') return 'unknown';

    const providerIp =
        normalizeIp(request.headers.get('x-vercel-forwarded-for')) ||
        normalizeIp(request.headers.get('cf-connecting-ip')) ||
        normalizeIp(request.headers.get('x-real-ip'));
    if (providerIp) return providerIp;

    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
        const candidates = forwardedFor
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);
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

    if (store.size >= 10_000) {
        for (const [storedKey, state] of store) {
            if (now >= state.resetAt) store.delete(storedKey);
        }
        if (!store.has(key) && store.size >= 10_000) {
            return { allowed: false, remaining: 0, resetAt: now + config.windowMs };
        }
    }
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

export async function checkRateLimit(request: NextRequest, config: RateLimitConfig): Promise<RateLimitResult> {
    // Escape hatch for automated test runs where many requests share a single
    // client IP and would otherwise trip per-IP limits. Never enabled in prod.
    if (process.env.RATE_LIMIT_DISABLED === '1' && process.env.NODE_ENV !== 'production') {
        return { allowed: true, remaining: config.limit, resetAt: Date.now() + config.windowMs };
    }

    if (process.env.RATE_LIMIT_STORE === 'memory' && process.env.NODE_ENV !== 'production') {
        return checkRateLimitMemory(request, config);
    }

    await connectDB();

    const now = new Date();
    const windowEnd = new Date(now.getTime() + config.windowMs);
    const key = `${config.key}:${getClientIp(request)}`;

    // One atomic round trip (it used to be up to four): open a new window when
    // there is none or the last one has ended, otherwise count this request in
    // the current one. Every $cond reads the document as it was before this
    // update. If two first requests race on the unique `key`, the server
    // retries the losing upsert as an update.
    const inWindow = { $gt: ['$resetAt', now] };
    const doc = await RateLimit.collection.findOneAndUpdate(
        { key },
        [
            {
                $set: {
                    count: { $cond: [inWindow, { $add: ['$count', 1] }, 1] },
                    resetAt: { $cond: [inWindow, '$resetAt', windowEnd] },
                    expiresAt: { $cond: [inWindow, '$expiresAt', windowEnd] },
                },
            },
        ],
        { upsert: true, returnDocument: 'after' },
    );

    const count: number = doc?.count ?? 1;
    const resetAt = doc?.resetAt instanceof Date ? doc.resetAt.getTime() : windowEnd.getTime();
    if (count > config.limit) {
        return { allowed: false, remaining: 0, resetAt };
    }
    return { allowed: true, remaining: Math.max(0, config.limit - count), resetAt };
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
    message: string,
): Promise<NextResponse | null> {
    const rate = await checkRateLimit(request, config);
    if (rate.allowed) {
        return null;
    }

    const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
    return NextResponse.json({ error: message }, { status: 429, headers: { 'Retry-After': String(retryAfter) } });
}
