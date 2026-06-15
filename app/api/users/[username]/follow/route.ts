import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import Follow from '@/lib/models/Follow';
import Notification from '@/lib/models/Notification';
import { suggestedUsersCache, CacheKeys } from '@/lib/cache';
import { handleApiError } from '@/lib/api/handle-api-error';
import { checkRateLimit } from '@/lib/rate-limit';
import { isInternalOnlyUser, shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    const rate = await checkRateLimit(request, {
        key: 'follow:toggle',
        limit: 60,
        windowMs: 60_000,
    });
    if (!rate.allowed) {
        const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
        return NextResponse.json(
            { error: 'Too many follow requests. Please slow down.' },
            { status: 429, headers: { 'Retry-After': String(retryAfter) } }
        );
    }

    await connectDB();
    const currentUser = await getAuthUser(request);

    if (!currentUser) {
        return NextResponse.json(
            { error: 'Authentication required' },
            { status: 401 }
        );
    }

    if (isInternalOnlyUser(currentUser)) {
        return NextResponse.json(
            { error: 'This account cannot use public social features' },
            { status: 403 }
        );
    }

    const params = await context.params;
    const { username: targetUsername } = params;

    const session = await mongoose.startSession();
    let response: NextResponse | null = null;

    try {
        await session.withTransaction(async () => {
            const targetUser = await User.findOne(
                { username: { $regex: buildCaseInsensitiveUsernameRegex(targetUsername) } },
                null,
                { session }
            );

            if (!targetUser || shouldHideUserFromPublic(targetUser)) {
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

            // Toggle follow using Follow collection only
            const existing = await Follow.findOneAndDelete(
                { follower: currentUser._id, following: targetUser._id },
                { session }
            );

            let isFollowing: boolean;

            if (existing) {
                // ✅ UNFOLLOW
                isFollowing = false;
            } else {
                // ✅ FOLLOW
                isFollowing = true;
                try {
                    await Follow.create([{
                        follower: currentUser._id,
                        following: targetUser._id
                    }], { session });
                } catch (error: any) {
                    // Duplicate key (race condition) - treat as already followed
                    if (error?.code !== 11000) {
                        throw error;
                    }
                }

                await Notification.create([{
                    user: targetUser._id,
                    type: 'new_follower',
                    title: 'New follower',
                    message: `${currentUser.displayName || currentUser.username} started following you.`,
                    read: false,
                    metadata: {
                        fromUserId: currentUser._id
                    }
                }], { session });
            }

            // Fetch updated followers count within the transaction or after?
            // Inside ensures consistency but might slow down commit? 
            // Actually, safe to just return data. 
            // Note: withTransaction auto-commits if successful.

            const [followersCount, followingCount] = await Promise.all([
                Follow.countDocuments({ following: targetUser._id }).session(session),
                Follow.countDocuments({ follower: currentUser._id }).session(session),
            ]);

            response = NextResponse.json({
                isFollowing,
                followersCount,
                followingCount,
            });
        });

    } catch (error) {
        console.error('Follow error:', error);
        // If we already set a response (e.g. 404), return that.
        // If not, it's a real 500.
        // check if response is set? 
        // Note: withTransaction generally throws if it fails all retries.
        return handleApiError(error as any, 'Failed to update follow status');
    } finally {
        session.endSession();
    }

    if (currentUser?._id) {
        const cacheKey = CacheKeys.suggestedUsers(currentUser._id.toString());
        await suggestedUsersCache.delete(cacheKey);
    }

    return response || NextResponse.json(
        { error: 'Unexpected error' },
        { status: 500 }
    );
}
