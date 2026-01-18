// File: app/api/users/suggested/route.ts
// Purpose: Provides a list of suggested users for the current user to follow.
// Working: Excludes the current user and users they already follow, then returns a random sample of three users.
// Used by: Frontend sidebar to show user suggestions for following.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import mongoose from 'mongoose';

export async function GET(req: NextRequest) {
    try {
        await connectDB();

        // Get current user if authenticated
        const currentUser = await getAuthUser(req);
        const currentUserId = currentUser?._id?.toString();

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

        // Get random suggested users (limit to 3 for the sidebar)
        const users = await User.aggregate([
            { $match: query },
            { $sample: { size: 3 } },
            {
                $project: {
                    _id: 1,
                    username: 1,
                    displayName: 1,
                    avatar: 1,
                    followers: 1
                }
            }
        ]);

        // Check if current user is following these users
        const usersWithFollowStatus = users.map(user => ({
            _id: user._id.toString(),
            username: user.username,
            displayName: user.displayName,
            avatar: user.avatar,
            isFollowing: currentUserId ? user.followers?.some((id: any) => id.toString() === currentUserId) : false
        }));

        return NextResponse.json({
            success: true,
            users: usersWithFollowStatus
        });
    } catch (error: any) {
        console.error('Error fetching suggested users:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Failed to fetch suggested users' },
            { status: 500 }
        );
    }
}
