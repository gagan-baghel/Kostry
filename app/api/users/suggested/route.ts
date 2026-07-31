// File: app/api/users/suggested/route.ts
// Purpose: Provides a list of suggested users for the current user to follow.
// Working: Excludes the current user and users they already follow, then returns a random sample of three users.
// Used by: Frontend sidebar to show user suggestions for following.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import mongoose from 'mongoose';
import { suggestedUsersCache, CacheKeys } from '@/lib/cache';
import Follow from '@/lib/models/Follow';
import { handleApiError } from '@/lib/api/handle-api-error';
import { getPublicUserVisibilityFilter } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            req,
            { key: 'users:suggested', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        // Get current user if authenticated
        const currentUser = await getAuthUser(req);
        const currentUserId = currentUser?._id?.toString();

        // PERFORMANCE: Check cache first (5 minute TTL)
        if (currentUserId) {
            const cacheKey = CacheKeys.suggestedUsers(currentUserId);
            const cached = await suggestedUsersCache.get(cacheKey);

            if (cached) {
                return NextResponse.json(cached, {
                    headers: {
                        'X-Cache': 'HIT',
                        'Cache-Control': 'private, no-store',
                        'Vary': 'Cookie',
                    },
                });
            }
        }

        // Build query to exclude current user and people they already follow
        const query: any = {
            ...getPublicUserVisibilityFilter(),
        };
        const excludedUserIds: any[] = [];
        if (currentUser && currentUserId) {
            excludedUserIds.push(new mongoose.Types.ObjectId(currentUserId));
            const followDocs = await Follow.find({ follower: currentUser._id })
                .select('following')
                .lean();

            const followingIds = followDocs.map((doc: any) => doc.following);

            if (followingIds.length > 0) {
                const normalized = followingIds.map((id: any) =>
                    typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id
                );
                excludedUserIds.push(...normalized);
            }
            query._id = { $nin: excludedUserIds };
        }

        // PERFORMANCE: Replace $sample with skip/limit for better performance
        // Get total count of eligible users
        const totalCount = await User.countDocuments(query);

        // Calculate random skip values for 3 users
        const limit = 3;
        const randomUsers = [];

        if (totalCount > 0) {
            // If we have enough users, get 3 random ones
            const skip = totalCount > limit ? Math.floor(Math.random() * (totalCount - limit)) : 0;

            const users = await User.find(query)
                .select('_id username displayName avatar')
                .skip(skip)
                .limit(limit)
                .lean();

            randomUsers.push(...users);
        }

        // Check if current user is following these users
        let followingSet = new Set<string>();
        if (currentUserId && randomUsers.length > 0) {
            const ids = randomUsers.map((u: any) => u._id);
            const followingDocs = await Follow.find({
                follower: currentUserId,
                following: { $in: ids }
            }).select('following').lean();
            followingSet = new Set(followingDocs.map((d: any) => d.following.toString()));
        }

        const usersWithFollowStatus = randomUsers.map(user => ({
            _id: user._id.toString(),
            username: user.username,
            displayName: user.displayName,
            avatar: user.avatar,
            isFollowing: followingSet.has(user._id.toString())
        })).filter(user => {
            if (!currentUserId) return true;
            if (user._id === currentUserId) return false;
            if (user.isFollowing) return false;
            return true;
        });

        const response = {
            success: true,
            users: usersWithFollowStatus
        };

        // Cache for 5 minutes if user is authenticated
        if (currentUserId) {
            const cacheKey = CacheKeys.suggestedUsers(currentUserId);
            await suggestedUsersCache.set(cacheKey, response, 300000);
        }

        const headers: Record<string, string> = currentUserId
            ? {
                'X-Cache': 'MISS',
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
            : {
                'X-Cache': 'MISS',
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
            };

        return NextResponse.json(response, { headers });
    } catch (error: unknown) {
        console.error('Error fetching suggested users:', error);
        return handleApiError(error as any, 'Failed to fetch suggested users');
    }
}
