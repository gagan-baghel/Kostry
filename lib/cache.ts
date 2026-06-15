/**
 * Cache utility for API responses.
 *
 * Backed by Upstash Redis when configured (shared across all serverless
 * instances), with a transparent in-process LRU fallback when Redis isn't set
 * up. The exported cache instances expose an async get/set/delete API so the
 * Redis path can be awaited; call sites must `await` them.
 */

import { getRedis } from '@/lib/redis';

interface CacheEntry<T> {
    value: T;
    expiresAt: number;
}

class LRUCache<T = any> {
    private cache: Map<string, CacheEntry<T>>;
    private maxSize: number;

    constructor(maxSize = 1000) {
        this.cache = new Map();
        this.maxSize = maxSize;
    }

    get(key: string): T | null {
        const entry = this.cache.get(key);

        if (!entry) {
            return null;
        }

        // Check if expired
        if (Date.now() > entry.expiresAt) {
            this.cache.delete(key);
            return null;
        }

        // Move to end (LRU)
        this.cache.delete(key);
        this.cache.set(key, entry);

        return entry.value;
    }

    set(key: string, value: T, ttlMs = 60000): void {
        // Remove oldest if at capacity
        if (this.cache.size >= this.maxSize) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey) {
                this.cache.delete(firstKey);
            }
        }

        this.cache.set(key, {
            value,
            expiresAt: Date.now() + ttlMs,
        });
    }

    delete(key: string): void {
        this.cache.delete(key);
    }

    clear(): void {
        this.cache.clear();
    }

    // Clear all keys matching a pattern
    clearPattern(pattern: string): void {
        const regex = new RegExp(pattern);
        for (const key of this.cache.keys()) {
            if (regex.test(key)) {
                this.cache.delete(key);
            }
        }
    }

    size(): number {
        return this.cache.size;
    }
}

/**
 * Cache backed by Redis when available, otherwise an in-process LRU.
 *
 * When Redis is enabled, all instances/regions share the same cache, so hit
 * rates don't collapse with serverless fan-out and invalidation is global. When
 * it isn't, behavior matches the previous per-instance LRU. Redis errors never
 * fail the request — they fall back to the in-memory copy.
 */
class HybridCache<T = any> {
    private lru: LRUCache<T>;
    private namespace: string;

    constructor(namespace: string, maxSize = 1000) {
        this.lru = new LRUCache<T>(maxSize);
        this.namespace = namespace;
    }

    private redisKey(key: string): string {
        return `cache:${this.namespace}:${key}`;
    }

    async get(key: string): Promise<T | null> {
        const redis = getRedis();
        if (redis) {
            try {
                const value = await redis.get<T>(this.redisKey(key));
                return value ?? null;
            } catch (error) {
                console.error('HybridCache.get redis error, using memory fallback:', error);
            }
        }
        return this.lru.get(key);
    }

    async set(key: string, value: T, ttlMs = 60000): Promise<void> {
        const redis = getRedis();
        if (redis) {
            try {
                await redis.set(this.redisKey(key), value as unknown, { px: ttlMs });
                return;
            } catch (error) {
                console.error('HybridCache.set redis error, using memory fallback:', error);
            }
        }
        this.lru.set(key, value, ttlMs);
    }

    async delete(key: string): Promise<void> {
        const redis = getRedis();
        if (redis) {
            try {
                await redis.del(this.redisKey(key));
                return;
            } catch (error) {
                console.error('HybridCache.delete redis error, using memory fallback:', error);
            }
        }
        this.lru.delete(key);
    }
}

// Global cache instances
export const userCache = new HybridCache<any>('user', 1000); // Cache up to 1000 users
export const suggestedUsersCache = new HybridCache<any>('suggested', 100); // Cache suggested users per user
export const trendingCache = new HybridCache<any>('trending', 10); // Cache trending lists

/**
 * Cache helper functions
 */

export const CacheKeys = {
    user: (userId: string) => `user:${userId}`,
    trending: () => `trending:stories`,
    suggestedUsers: (userId: string) => `suggested:${userId}`,
    authUser: (userId: string) => `auth:${userId}`,
};



export default LRUCache;
