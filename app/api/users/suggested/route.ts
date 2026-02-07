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
import SuggestedUserSet from '@/lib/models/SuggestedUserSet';

const PRECOMPUTE_TTL_MS = 15 * 60 * 1000;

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
                        'Cache-Control': 'private, no-store',
                        'Vary': 'Cookie',
                    },
                });
            }
        }

        // Build query to exclude current user and people they already follow
        const query: any = {};
        const excludedUserIds: any[] = [];
        if (currentUser && currentUserId) {
            excludedUserIds.push(new mongoose.Types.ObjectId(currentUserId));
            const followingIds = await Follow.find({ follower: currentUser._id })
                .distinct('following');

            if (followingIds.length > 0) {
                const normalized = followingIds.map((id: any) =>
                    typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id
                );
                excludedUserIds.push(...normalized);
            }
            query._id = { $nin: excludedUserIds };
        }

        let usersWithFollowStatus: Array<{
            _id: string;
            username: string;
            displayName: string;
            avatar?: string;
            isFollowing: boolean;
        }> = [];

        if (currentUserId) {
            const now = new Date();
            const cachedSet = await SuggestedUserSet.findOne({ user: currentUserId, expiresAt: { $gt: now } }).lean();
            if (cachedSet && cachedSet.users?.length > 0) {
                usersWithFollowStatus = cachedSet.users.map((u: any) => ({
                    _id: u._id.toString(),
                    username: u.username,
                    displayName: u.displayName,
                    avatar: u.avatar,
                    isFollowing: false,
                }));
            } else {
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

                usersWithFollowStatus = randomUsers.map(user => ({
                    _id: user._id.toString(),
                    username: user.username,
                    displayName: user.displayName,
                    avatar: user.avatar,
                    isFollowing: false
                })).filter(user => {
                    if (user._id === currentUserId) return false;
                    return true;
                });

                await SuggestedUserSet.findOneAndUpdate(
                    { user: currentUserId },
                    {
                        $set: {
                            users: usersWithFollowStatus.map(u => ({
                                _id: new mongoose.Types.ObjectId(u._id),
                                username: u.username,
                                displayName: u.displayName,
                                avatar: u.avatar,
                            })),
                            expiresAt: new Date(Date.now() + PRECOMPUTE_TTL_MS),
                        }
                    },
                    { upsert: true }
                );
            }
        } else {
            // Anonymous users: compute directly without caching
            const totalCount = await User.countDocuments(query);
            const limit = 3;
            if (totalCount > 0) {
                const skip = totalCount > limit ? Math.floor(Math.random() * (totalCount - limit)) : 0;
                const users = await User.find(query)
                    .select('_id username displayName avatar')
                    .skip(skip)
                    .limit(limit)
                    .lean();
                usersWithFollowStatus = users.map(user => ({
                    _id: user._id.toString(),
                    username: user.username,
                    displayName: user.displayName,
                    avatar: user.avatar,
                    isFollowing: false,
                }));
            }
        }

        const response = {
            success: true,
            users: usersWithFollowStatus
        };

        // Cache for 5 minutes if user is authenticated
        if (currentUserId) {
            const cacheKey = CacheKeys.suggestedUsers(currentUserId);
            suggestedUsersCache.set(cacheKey, response, 300000);
        }

        const headers = currentUserId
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
    } catch (error: any) {
        console.error('Error fetching suggested users:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Failed to fetch suggested users' },
            { status: 500 }
        );
    }
}
