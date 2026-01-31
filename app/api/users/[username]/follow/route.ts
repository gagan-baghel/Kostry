import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';

export async function POST(
    request: NextRequest,
    context: { params: { username: string } }
) {
    await connectDB();
    const currentUser = await getAuthUser(request);

    if (!currentUser) {
        return NextResponse.json(
            { error: 'Authentication required' },
            { status: 401 }
        );
    }

    const { username: targetUsername } = context.params;

    const session = await mongoose.startSession();
    let response: NextResponse | null = null;

    try {
        await session.withTransaction(async () => {
            const targetUser = await User.findOne(
                { username: targetUsername },
                null,
                { session }
            );

            if (!targetUser) {
                response = NextResponse.json(
                    { error: 'User not found' },
                    { status: 404 }
                );
                await session.abortTransaction();
                return;
            }

            if (currentUser._id.equals(targetUser._id)) {
                response = NextResponse.json(
                    { error: 'Cannot follow yourself' },
                    { status: 400 }
                );
                await session.abortTransaction();
                return;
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

            // Fetch updated followers count within the transaction or after?
            // Inside ensures consistency but might slow down commit? 
            // Actually, safe to just return data. 
            // Note: withTransaction auto-commits if successful.

            const updatedTargetUser = await User.findById(targetUser._id)
                .select('followers')
                .session(session);

            response = NextResponse.json({
                isFollowing,
                followersCount: updatedTargetUser?.followers.length || 0
            });
        });

    } catch (error) {
        console.error('Follow error:', error);
        // If we already set a response (e.g. 404), return that.
        // If not, it's a real 500.
        // check if response is set? 
        // Note: withTransaction generally throws if it fails all retries.

        return NextResponse.json(
            { error: 'Failed to update follow status' },
            { status: 500 }
        );
    } finally {
        session.endSession();
    }

    return response || NextResponse.json(
        { error: 'Unexpected error' },
        { status: 500 }
    );
}
