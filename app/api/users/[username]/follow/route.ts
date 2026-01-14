import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        await connectDB();
        const currentUser = await getAuthUser(request);

        if (!currentUser) {
            return NextResponse.json(
                { error: 'Not authenticated' },
                { status: 401 }
            );
        }

        const params = await context.params;
        const targetUsername = params.username;
        const targetUser = await User.findOne({ username: targetUsername });

        if (!targetUser) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        if (currentUser._id.toString() === targetUser._id.toString()) {
            return NextResponse.json(
                { error: 'Cannot follow yourself' },
                { status: 400 }
            );
        }

        // Use .some() with toString() for robust ObjectId comparison
        const isFollowing = currentUser.following.some(id => id.toString() === targetUser._id.toString());

        if (isFollowing) {
            // Unfollow
            currentUser.following = currentUser.following.filter(id => id.toString() !== targetUser._id.toString());
            targetUser.followers = targetUser.followers.filter(id => id.toString() !== currentUser._id.toString());
        } else {
            // Follow
            // Prevent duplicates (though .some above handles the toggle logic, strictly safe)
            currentUser.following.push(targetUser._id.toString());
            targetUser.followers.push(currentUser._id.toString());

            // Add notification
            targetUser.notifications.push({
                type: 'follow',
                from: currentUser._id.toString(),
                read: false,
                createdAt: new Date()
            });
        }

        await currentUser.save();
        await targetUser.save();

        return NextResponse.json({
            isFollowing: !isFollowing,
            followersCount: targetUser.followers.length
        });

    } catch (error: any) {
        console.error('Follow error:', error);
        return NextResponse.json(
            { error: 'Failed to update follow status' },
            { status: 500 }
        );
    }
}
