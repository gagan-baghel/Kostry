import Redis from 'ioredis';

// Redis client singleton
let redis: Redis | null = null;

export function getRedisClient(): Redis | null {
    // Skip Redis in development if not configured
    if (!process.env.REDIS_URL && process.env.NODE_ENV === 'development') {
        console.warn('Redis not configured. Caching will be disabled.');
        return null;
    }

    if (!redis) {
        try {
            redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
                maxRetriesPerRequest: 3,
                retryStrategy(times) {
                    const delay = Math.min(times * 50, 2000);
                    return delay;
                },
                reconnectOnError(err) {
                    const targetError = 'READONLY';
                    if (err.message.includes(targetError)) {
                        // Reconnect on READONLY errors
                        return true;
                    }
                    return false;
                },
            });

            redis.on('error', (err) => {
                console.error('Redis error:', err);
            });

            redis.on('connect', () => {
                console.log('Redis connected');
            });
        } catch (error) {
            console.error('Failed to initialize Redis:', error);
            return null;
        }
    }

    return redis;
}

export async function disconnectRedis(): Promise<void> {
    if (redis) {
        await redis.quit();
        redis = null;
    }
}

// Export for testing
export function resetRedisClient(): void {
    redis = null;
}
