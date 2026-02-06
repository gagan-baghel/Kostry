import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { userCache, CacheKeys } from '@/lib/cache';

export interface AuthenticatedRequest extends NextRequest {
    userId?: string;
    user?: any;
}


/**
 * Helper to get authenticated user from request
 * PERFORMANCE: Uses LRU cache to avoid repeated DB queries for the same user
 * Cache TTL: 60 seconds - balances freshness with performance
 */
export async function getAuthUser(request: NextRequest) {
    const { isAuthenticated, userId } = await auth();
    if (!isAuthenticated || !userId) {
        return null;
    }

    // PERFORMANCE: Check cache first
    const cacheKey = CacheKeys.authUser(userId);
    let user = userCache.get(cacheKey);

    if (user) {
        return user;
    }

    // Cache miss - fetch from database
    await connectDB();
    user = await User.findOne({ clerkUserId: userId }).select('-password').lean();

    if (user) {
        // Cache for 60 seconds
        userCache.set(cacheKey, user, 60000);
    }

    return user;
}
