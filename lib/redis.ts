/**
 * Redis client for rate limiting and idempotency
 * This is optional for development - features will gracefully degrade if Redis is not available
 */

// Simple Redis client interface
interface RedisClientType {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    setex(key: string, seconds: number, value: string): Promise<void>;
    incr(key: string): Promise<number>;
    pexpire(key: string, milliseconds: number): Promise<void>;
    ttl(key: string): Promise<number>;
    quit(): Promise<void>;
    connect(): Promise<void>;
    on(event: string, callback: (arg?: any) => void): void;
}

export type RedisClient = RedisClientType | null;

let redisClient: RedisClient = null;

/**
 * Get Redis client instance
 * Returns null if Redis is not configured or not available (development mode)
 * 
 * To enable Redis, install the 'redis' package and implement the client creation
 */
export function getRedisClient(): RedisClient {
    // Redis is currently disabled
    // To enable: install 'redis' package and implement client creation
    console.warn('Redis is not configured. Rate limiting and idempotency features are disabled.');
    return null;
}

/**
 * Close Redis connection
 */
export async function closeRedisConnection(): Promise<void> {
    if (redisClient) {
        try {
            await redisClient.quit();
            redisClient = null;
        } catch (error) {
            console.error('Error closing Redis connection:', error);
        }
    }
}
