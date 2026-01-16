import { NextRequest, NextResponse } from 'next/server';
import { getRedisClient } from '../redis';
import { errors } from './error-handler';

export interface RateLimitConfig {
    windowMs: number; // Time window in milliseconds
    maxRequests: number; // Maximum requests per window
    keyPrefix?: string; // Redis key prefix
    skipSuccessfulRequests?: boolean; // Don't count successful requests
}

const DEFAULT_CONFIGS = {
    anonymous: {
        windowMs: 15 * 60 * 1000, // 15 minutes
        maxRequests: 100,
        keyPrefix: 'ratelimit:anon',
    },
    authenticated: {
        windowMs: 15 * 60 * 1000, // 15 minutes
        maxRequests: 300,
        keyPrefix: 'ratelimit:auth',
    },
    write: {
        windowMs: 60 * 1000, // 1 minute
        maxRequests: 10,
        keyPrefix: 'ratelimit:write',
    },
};

/**
 * Rate limiting middleware using Redis
 */
export async function rateLimit(
    request: NextRequest,
    config?: RateLimitConfig,
    userId?: string
): Promise<{ limited: boolean; response?: NextResponse }> {
    const redis = getRedisClient();

    // Skip rate limiting if Redis is not available (development)
    if (!redis) {
        return { limited: false };
    }

    // Determine which config to use
    const rateLimitConfig = config || (userId ? DEFAULT_CONFIGS.authenticated : DEFAULT_CONFIGS.anonymous);

    // Create a unique key for this client
    const identifier = userId || getClientIdentifier(request);
    const key = `${rateLimitConfig.keyPrefix}:${identifier}`;

    try {
        // Get current count
        const current = await redis.get(key);
        const count = current ? parseInt(current, 10) : 0;

        if (count >= rateLimitConfig.maxRequests) {
            // Rate limit exceeded
            const ttl = await redis.ttl(key);
            const resetTime = Date.now() + (ttl * 1000);

            return {
                limited: true,
                response: NextResponse.json(
                    {
                        error: {
                            code: 'RATE_LIMIT_EXCEEDED',
                            message: 'Too many requests. Please try again later.',
                            status: 429,
                            retryAfter: ttl,
                            resetTime,
                        },
                    },
                    {
                        status: 429,
                        headers: {
                            'X-RateLimit-Limit': rateLimitConfig.maxRequests.toString(),
                            'X-RateLimit-Remaining': '0',
                            'X-RateLimit-Reset': resetTime.toString(),
                            'Retry-After': ttl.toString(),
                        },
                    }
                ),
            };
        }

        // Increment counter
        const newCount = await redis.incr(key);

        // Set expiry on first request
        if (newCount === 1) {
            await redis.pexpire(key, rateLimitConfig.windowMs);
        }

        // Calculate remaining requests
        const remaining = Math.max(0, rateLimitConfig.maxRequests - newCount);
        const ttl = await redis.ttl(key);
        const resetTime = Date.now() + (ttl * 1000);

        // Add rate limit headers to response (will be added by caller)
        return {
            limited: false,
            response: undefined,
        };
    } catch (error) {
        console.error('Rate limit error:', error);
        // On error, allow the request (fail open)
        return { limited: false };
    }
}

/**
 * Get client identifier from request
 */
function getClientIdentifier(request: NextRequest): string {
    // Try to get IP from various headers (for proxies/load balancers)
    const forwarded = request.headers.get('x-forwarded-for');
    const realIp = request.headers.get('x-real-ip');
    const cfConnectingIp = request.headers.get('cf-connecting-ip');

    const ip = cfConnectingIp || realIp || forwarded?.split(',')[0] || 'unknown';

    return ip;
}

/**
 * Add rate limit headers to response
 */
export async function addRateLimitHeaders(
    response: NextResponse,
    request: NextRequest,
    config?: RateLimitConfig,
    userId?: string
): Promise<NextResponse> {
    const redis = getRedisClient();

    if (!redis) {
        return response;
    }

    const rateLimitConfig = config || (userId ? DEFAULT_CONFIGS.authenticated : DEFAULT_CONFIGS.anonymous);
    const identifier = userId || getClientIdentifier(request);
    const key = `${rateLimitConfig.keyPrefix}:${identifier}`;

    try {
        const current = await redis.get(key);
        const count = current ? parseInt(current, 10) : 0;
        const remaining = Math.max(0, rateLimitConfig.maxRequests - count);
        const ttl = await redis.ttl(key);
        const resetTime = Date.now() + (ttl * 1000);

        response.headers.set('X-RateLimit-Limit', rateLimitConfig.maxRequests.toString());
        response.headers.set('X-RateLimit-Remaining', remaining.toString());
        response.headers.set('X-RateLimit-Reset', resetTime.toString());
    } catch (error) {
        console.error('Add rate limit headers error:', error);
    }

    return response;
}

/**
 * Example usage in API route:
 * 
 * export async function POST(request: NextRequest) {
 *   const user = optionalAuth(request);
 *   
 *   // Check rate limit
 *   const { limited, response } = await rateLimit(request, DEFAULT_CONFIGS.write, user?.userId);
 *   if (limited && response) {
 *     return response;
 *   }
 * 
 *   // Process request...
 *   const result = NextResponse.json({ success: true });
 *   
 *   // Add rate limit headers
 *   return addRateLimitHeaders(result, request, DEFAULT_CONFIGS.write, user?.userId);
 * }
 */
