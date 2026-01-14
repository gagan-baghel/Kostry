import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        await connectDB();
        const currentUser = await getAuthUser(request);
        const params = await context.params;
        const { username } = params;

        const user = await User.findOne({ username }).populate('followers', 'username displayName avatar bio');

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        const followers = user.followers.map((u: any) => {
            const userObj = u.toObject ? u.toObject() : u;
            return {
                ...userObj,
                isFollowing: currentUser ? currentUser.following.some((id: any) => id.toString() === u._id.toString()) : false
            };
        });

        return NextResponse.json({
            followers
        });

    } catch (error: any) {
        console.error('Get followers error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch followers' },
            { status: 500 }
        );
    }
}
