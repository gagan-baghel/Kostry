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

export async function GET(req: NextRequest) {
    try {
        await connectDB();

        // Get current user if authenticated
        const currentUser = await getAuthUser(req);
        const currentUserId = currentUser?._id?.toString();

        // PERFORMANCE: Check cache first (5 minute TTL)
        if (currentUserId) {
            const cacheKey = CacheKeys.suggestedUsers(currentUserId);
            const cached = suggestedUsersCache.get(cacheKey);

            if (cached) {
                return NextResponse.json(cached, {
                    headers: {
                        'X-Cache': 'HIT',
                        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
                    },
                });
            }
        }

        // Build query to exclude current user and people they already follow
        const query: any = {};
        const excludedUserIds: any[] = [];
        if (currentUser && currentUserId) {
            excludedUserIds.push(new mongoose.Types.ObjectId(currentUserId));
            if (currentUser.following && currentUser.following.length > 0) {
                // Ensure all IDs are ObjectIDs
                const followingIds = currentUser.following.map((id: any) =>
                    typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id
                );
                excludedUserIds.push(...followingIds);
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
                .select('_id username displayName avatar followers')
                .skip(skip)
                .limit(limit)
                .lean();

            randomUsers.push(...users);
        }

        // Check if current user is following these users
        const usersWithFollowStatus = randomUsers.map(user => ({
            _id: user._id.toString(),
            username: user.username,
            displayName: user.displayName,
            avatar: user.avatar,
            isFollowing: currentUserId ? user.followers?.some((id: any) => id.toString() === currentUserId) : false
        }));

        const response = {
            success: true,
            users: usersWithFollowStatus
        };

        // Cache for 5 minutes if user is authenticated
        if (currentUserId) {
            const cacheKey = CacheKeys.suggestedUsers(currentUserId);
            suggestedUsersCache.set(cacheKey, response, 300000);
        }

        return NextResponse.json(response, {
            headers: {
                'X-Cache': 'MISS',
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
            },
        });
    } catch (error: any) {
        console.error('Error fetching suggested users:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Failed to fetch suggested users' },
            { status: 500 }
        );
    }
}
