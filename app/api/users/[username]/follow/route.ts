import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    await connectDB();

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const currentUser = await getAuthUser(request);

        if (!currentUser) {
            await session.abortTransaction();
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { username: targetUsername } = await context.params;

        const targetUser = await User.findOne(
            { username: targetUsername },
            null,
            { session }
        );

        if (!targetUser) {
            await session.abortTransaction();
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        if (currentUser._id.equals(targetUser._id)) {
            await session.abortTransaction();
            return NextResponse.json(
                { error: 'Cannot follow yourself' },
                { status: 400 }
            );
        }

        /**
         * 🔒 ATOMIC FOLLOW CHECK
         * MongoDB decides follow vs unfollow
         */
        const followResult = await User.updateOne(
            {
                _id: currentUser._id,
                following: { $ne: targetUser._id }
            },
            {
                $addToSet: { following: targetUser._id }
            },
            { session }
        );

        let isFollowing: boolean;

        if (followResult.modifiedCount === 1) {
            // ✅ FOLLOW
            isFollowing = true;

            await User.updateOne(
                { _id: targetUser._id },
                {
                    $addToSet: { followers: currentUser._id },
                    $push: {
                        notifications: {
                            type: 'follow',
                            from: currentUser._id,
                            read: false,
                            createdAt: new Date()
                        }
                    }
                },
                { session }
            );
        } else {
            // ✅ UNFOLLOW
            isFollowing = false;

            await User.updateOne(
                { _id: currentUser._id },
                { $pull: { following: targetUser._id } },
                { session }
            );

            await User.updateOne(
                { _id: targetUser._id },
                { $pull: { followers: currentUser._id } },
                { session }
            );
        }

        await session.commitTransaction();
        session.endSession();

        const updatedTargetUser = await User.findById(targetUser._id)
            .select('followers');

        return NextResponse.json({
            isFollowing,
            followersCount: updatedTargetUser?.followers.length || 0
        });

    } catch (error) {
        await session.abortTransaction();
        session.endSession();

        console.error('Follow error:', error);
        return NextResponse.json(
            { error: 'Failed to update follow status' },
            { status: 500 }
        );
    }
}
