import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractToken } from '@/lib/auth';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { userCache, CacheKeys } from '@/lib/cache';

export interface AuthenticatedRequest extends NextRequest {
    userId?: string;
    user?: any;
}

/**
 * Middleware to authenticate API requests
 * Extracts and verifies JWT token from Authorization header
 */
export async function authenticate(request: NextRequest) {
    try {
        const authHeader = request.headers.get('authorization');
        const headerToken = extractToken(authHeader);
        const cookieToken = request.cookies.get('kostry_token')?.value || null;
        const token = headerToken || cookieToken;

        if (!token) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const decoded = verifyToken(token);

        if (!decoded) {
            return NextResponse.json(
                { error: 'Invalid or expired token' },
                { status: 401 }
            );
        }

        // Connect to database and fetch user
        await connectDB();
        const user = await User.findById(decoded.userId).select('-password');

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 401 }
            );
        }

        if (user.passwordChangedAt && decoded.iat) {
            const passwordChangedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
            if (decoded.iat < passwordChangedAtSeconds) {
                return NextResponse.json(
                    { error: 'Invalid or expired token' },
                    { status: 401 }
                );
            }
        }

        // Attach user to request (we'll use this pattern in route handlers)
        return { userId: decoded.userId, user };
    } catch {
        return NextResponse.json(
            { error: 'Authentication failed' },
            { status: 401 }
        );
    }
}

/**
 * Helper to get authenticated user from request
 * PERFORMANCE: Uses LRU cache to avoid repeated DB queries for the same user
 * Cache TTL: 60 seconds - balances freshness with performance
 */
export async function getAuthUser(request: NextRequest) {
    const authHeader = request.headers.get('authorization');
    const headerToken = extractToken(authHeader);
    const cookieToken = request.cookies.get('kostry_token')?.value || null;
    const token = headerToken || cookieToken;

    if (!token) {
        return null;
    }

    const decoded = verifyToken(token);
    if (!decoded) {
        return null;
    }

    // PERFORMANCE: Check cache first
    const cacheKey = CacheKeys.authUser(decoded.userId);
    let user = userCache.get(cacheKey);

    if (user) {
        if (user.passwordChangedAt && decoded.iat) {
            const passwordChangedAtSeconds = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
            if (decoded.iat < passwordChangedAtSeconds) {
                return null;
            }
        }
        return user;
    }

    // Cache miss - fetch from database
    await connectDB();
    user = await User.findById(decoded.userId).select('-password').lean();

    if (user) {
        if (user.passwordChangedAt && decoded.iat) {
            const passwordChangedAtSeconds = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
            if (decoded.iat < passwordChangedAtSeconds) {
                return null;
            }
        }
        // Cache for 60 seconds
        userCache.set(cacheKey, user, 60000);
    }

    return user;
}
