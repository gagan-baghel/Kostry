import { NextRequest, NextResponse } from 'next/server';
import { getRedisClient } from '../redis';

export interface IdempotencyOptions {
    ttl?: number; // Time to live in seconds (default: 24 hours)
    namespace?: string;
}

const DEFAULT_TTL = 86400; // 24 hours
const DEFAULT_NAMESPACE = 'idempotency';

/**
 * Idempotency middleware to prevent duplicate operations
 * Uses Redis to store idempotency keys
 */
export async function checkIdempotency(
    request: NextRequest,
    options: IdempotencyOptions = {}
): Promise<{ isDuplicate: boolean; response?: NextResponse }> {
    const redis = getRedisClient();

    // If Redis is not available, skip idempotency check
    if (!redis) {
        return { isDuplicate: false };
    }

    // Get idempotency key from header
    const idempotencyKey = request.headers.get('idempotency-key');

    if (!idempotencyKey) {
        return { isDuplicate: false };
    }

    const namespace = options.namespace || DEFAULT_NAMESPACE;
    const cacheKey = `${namespace}:${idempotencyKey}`;

    try {
        // Check if this key has been used before
        const cached = await redis.get(cacheKey);

        if (cached) {
            // This is a duplicate request, return cached response
            const cachedResponse = JSON.parse(cached);
            return {
                isDuplicate: true,
                response: NextResponse.json(cachedResponse.body, {
                    status: cachedResponse.status,
                    headers: cachedResponse.headers,
                }),
            };
        }

        return { isDuplicate: false };
    } catch (error) {
        console.error('Idempotency check error:', error);
        // On error, allow the request to proceed
        return { isDuplicate: false };
    }
}

/**
 * Store the response for an idempotency key
 */
export async function storeIdempotentResponse(
    request: NextRequest,
    response: NextResponse,
    options: IdempotencyOptions = {}
): Promise<void> {
    const redis = getRedisClient();

    if (!redis) {
        return;
    }

    const idempotencyKey = request.headers.get('idempotency-key');

    if (!idempotencyKey) {
        return;
    }

    const namespace = options.namespace || DEFAULT_NAMESPACE;
    const cacheKey = `${namespace}:${idempotencyKey}`;
    const ttl = options.ttl || DEFAULT_TTL;

    try {
        // Clone the response to read the body
        const clonedResponse = response.clone();
        const body = await clonedResponse.json();

        const cachedResponse = {
            status: response.status,
            headers: Object.fromEntries(response.headers.entries()),
            body,
        };

        await redis.setex(cacheKey, ttl, JSON.stringify(cachedResponse));
    } catch (error) {
        console.error('Store idempotent response error:', error);
        // Silently fail, don't block the response
    }
}

/**
 * Generate a unique idempotency key
 * Useful for client-side code
 */
export function generateIdempotencyKey(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
}

/**
 * Example usage in API route:
 * 
 * export async function POST(request: NextRequest) {
 *   // Check for duplicate request
 *   const { isDuplicate, response } = await checkIdempotency(request);
 *   if (isDuplicate && response) {
 *     return response;
 *   }
 * 
 *   // Process the request
 *   const result = await processRequest(request);
 *   const newResponse = NextResponse.json(result);
 * 
 *   // Store the response for future duplicate requests
 *   await storeIdempotentResponse(request, newResponse);
 * 
 *   return newResponse;
 * }
 */
