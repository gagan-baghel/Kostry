import { Redis } from '@upstash/redis';

/**
 * Shared Redis client (Upstash, HTTP-based — safe for serverless where TCP
 * pools don't survive between invocations).
 *
 * Returns `null` when the Upstash env vars are not configured, so the rest of
 * the app can transparently fall back to its in-process behavior (in-memory
 * cache / Mongo-backed rate limiting) in local dev and environments that
 * haven't provisioned Redis yet. Nothing here throws on a missing config.
 */
let client: Redis | null | undefined;

export function getRedis(): Redis | null {
    if (client !== undefined) {
        return client;
    }

    // The Vercel Marketplace integration (Upstash for Redis) injects the KV_*
    // names; a manually created Upstash database gives the UPSTASH_* ones.
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

    if (!url || !token) {
        client = null;
        return client;
    }

    try {
        client = new Redis({ url, token });
    } catch (error) {
        console.error('Failed to initialize Upstash Redis client; falling back:', error);
        client = null;
    }

    return client;
}

export function isRedisEnabled(): boolean {
    return getRedis() !== null;
}
