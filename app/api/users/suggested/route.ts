import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';

export async function GET(req: NextRequest) {
    try {
        await connectDB();

        // Get current user if authenticated
        const currentUser = await getAuthUser(req);
        const currentUserId = currentUser?._id?.toString();

        // Build query to exclude current user
        const query: any = {};
        if (currentUserId) {
            query._id = { $ne: currentUserId };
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
