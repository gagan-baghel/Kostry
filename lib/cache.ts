/**
 * Simple in-memory LRU cache utility for API responses
 * Provides fast caching without external dependencies (Redis)
 */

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

// Global cache instances
export const userCache = new LRUCache<any>(1000); // Cache up to 1000 users
export const storiesCache = new LRUCache<any>(500); // Cache up to 500 story lists
export const suggestedUsersCache = new LRUCache<any>(100); // Cache suggested users per user
export const trendingCache = new LRUCache<any>(10); // Cache trending lists

/**
 * Cache helper functions
 */

export const CacheKeys = {
    user: (userId: string) => `user:${userId}`,
    stories: (params: string) => `stories:${params}`,
    trending: () => `trending:stories`,
    suggestedUsers: (userId: string) => `suggested:${userId}`,
    authUser: (userId: string) => `auth:${userId}`,
};

/**
 * Invalidate user cache when user is updated
 */
export function invalidateUserCache(userId: string): void {
    userCache.delete(CacheKeys.user(userId));
    userCache.delete(CacheKeys.authUser(userId));
    // Clear suggested users cache as user data changed
    userCache.clearPattern(`suggested:`);
}

/**
 * Invalidate stories cache when stories are updated
 */
export function invalidateStoriesCache(): void {
    storiesCache.clear();
    trendingCache.clear();
}

export default LRUCache;
