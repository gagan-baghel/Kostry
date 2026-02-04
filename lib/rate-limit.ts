import { NextRequest } from 'next/server';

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
    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    return forwardedFor || request.headers.get('x-real-ip') || request.ip || 'unknown';
}

export function checkRateLimit(request: NextRequest, config: RateLimitConfig): RateLimitResult {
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
