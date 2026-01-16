import { getRedisClient } from './redis';

export interface CacheOptions {
    ttl?: number; // Time to live in seconds
    namespace?: string;
}

const DEFAULT_TTL = 300; // 5 minutes
const DEFAULT_NAMESPACE = 'kostry';

function getCacheKey(key: string, namespace: string = DEFAULT_NAMESPACE): string {
    return `${namespace}:${key}`;
}

export async function cacheGet<T>(key: string, options: CacheOptions = {}): Promise<T | null> {
    const redis = getRedisClient();
    if (!redis) return null;

    try {
        const cacheKey = getCacheKey(key, options.namespace);
        const cached = await redis.get(cacheKey);

        if (!cached) return null;

        return JSON.parse(cached) as T;
    } catch (error) {
        console.error('Cache get error:', error);
        return null;
    }
}

export async function cacheSet<T>(
    key: string,
    value: T,
    options: CacheOptions = {}
): Promise<boolean> {
    const redis = getRedisClient();
    if (!redis) return false;

    try {
        const cacheKey = getCacheKey(key, options.namespace);
        const ttl = options.ttl || DEFAULT_TTL;
        const serialized = JSON.stringify(value);

        await redis.setex(cacheKey, ttl, serialized);
        return true;
    } catch (error) {
        console.error('Cache set error:', error);
        return false;
    }
}

export async function cacheDelete(key: string, options: CacheOptions = {}): Promise<boolean> {
    const redis = getRedisClient();
    if (!redis) return false;

    try {
        const cacheKey = getCacheKey(key, options.namespace);
        await redis.del(cacheKey);
        return true;
    } catch (error) {
        console.error('Cache delete error:', error);
        return false;
    }
}

export async function cacheDeletePattern(
    pattern: string,
    options: CacheOptions = {}
): Promise<number> {
    const redis = getRedisClient();
    if (!redis) return 0;

    try {
        const cachePattern = getCacheKey(pattern, options.namespace);
        const keys = await redis.keys(cachePattern);

        if (keys.length === 0) return 0;

        await redis.del(...keys);
        return keys.length;
    } catch (error) {
        console.error('Cache delete pattern error:', error);
        return 0;
    }
}

export async function cacheExists(key: string, options: CacheOptions = {}): Promise<boolean> {
    const redis = getRedisClient();
    if (!redis) return false;

    try {
        const cacheKey = getCacheKey(key, options.namespace);
        const exists = await redis.exists(cacheKey);
        return exists === 1;
    } catch (error) {
        console.error('Cache exists error:', error);
        return false;
    }
}

// Cache namespaces for different data types
export const CacheNamespace = {
    TRENDING_STORIES: 'trending:stories',
    USER_FEED: 'feed:user',
    STORY: 'story',
    CHAPTER: 'chapter',
    USER: 'user',
    STATS: 'stats',
} as const;

// Cache TTLs for different data types (in seconds)
export const CacheTTL = {
    TRENDING: 900, // 15 minutes
    FEED: 300, // 5 minutes
    STORY: 600, // 10 minutes
    CHAPTER: 600, // 10 minutes
    USER: 1800, // 30 minutes
    STATS: 300, // 5 minutes
} as const;

// Helper functions for common cache operations
export const cache = {
    // Trending stories
    getTrendingStories: () =>
        cacheGet('all', { namespace: CacheNamespace.TRENDING_STORIES, ttl: CacheTTL.TRENDING }),

    setTrendingStories: (stories: unknown) =>
        cacheSet('all', stories, { namespace: CacheNamespace.TRENDING_STORIES, ttl: CacheTTL.TRENDING }),

    invalidateTrendingStories: () =>
        cacheDelete('all', { namespace: CacheNamespace.TRENDING_STORIES }),

    // User feed
    getUserFeed: (userId: string, feedType: string) =>
        cacheGet(`${userId}:${feedType}`, { namespace: CacheNamespace.USER_FEED, ttl: CacheTTL.FEED }),

    setUserFeed: (userId: string, feedType: string, feed: unknown) =>
        cacheSet(`${userId}:${feedType}`, feed, { namespace: CacheNamespace.USER_FEED, ttl: CacheTTL.FEED }),

    invalidateUserFeed: (userId: string) =>
        cacheDeletePattern(`${userId}:*`, { namespace: CacheNamespace.USER_FEED }),

    // Story
    getStory: (storyId: string) =>
        cacheGet(storyId, { namespace: CacheNamespace.STORY, ttl: CacheTTL.STORY }),

    setStory: (storyId: string, story: unknown) =>
        cacheSet(storyId, story, { namespace: CacheNamespace.STORY, ttl: CacheTTL.STORY }),

    invalidateStory: (storyId: string) =>
        cacheDelete(storyId, { namespace: CacheNamespace.STORY }),

    // Chapter
    getChapter: (chapterId: string) =>
        cacheGet(chapterId, { namespace: CacheNamespace.CHAPTER, ttl: CacheTTL.CHAPTER }),

    setChapter: (chapterId: string, chapter: unknown) =>
        cacheSet(chapterId, chapter, { namespace: CacheNamespace.CHAPTER, ttl: CacheTTL.CHAPTER }),

    invalidateChapter: (chapterId: string) =>
        cacheDelete(chapterId, { namespace: CacheNamespace.CHAPTER }),
};
