import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import Follow from '@/lib/models/Follow';
import Notification from '@/lib/models/Notification';
import { revalidateSuggestions } from '@/lib/cache-tags';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { pushSoon } from '@/lib/api/notify';
import { HttpError, runInTransaction } from '@/lib/api/transaction';
import { isInternalOnlyUser, shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    const limited = await rateLimitGuard(
        request,
        { key: 'follow:toggle', limit: 60, windowMs: 60_000 },
        'Too many follow requests. Please slow down.'
    );
    if (limited) return limited;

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

    try {
        const result = await runInTransaction(async (session) => {
            const targetUser = await User.findOne(
                { username: { $regex: buildCaseInsensitiveUsernameRegex(targetUsername) } },
                null,
                { session }
            );

            if (!targetUser || shouldHideUserFromPublic(targetUser)) {
                throw new HttpError(404, 'User not found');
            }

            if (currentUser._id.equals(targetUser._id)) {
                throw new HttpError(400, 'Cannot follow yourself');
            }

            // Toggle follow using Follow collection only
            const existing = await Follow.findOneAndDelete(
                { follower: currentUser._id, following: targetUser._id },
                { session }
            );

            let isFollowing: boolean;
            let notified: unknown = null;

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

                // Follow / unfollow / follow again must not ping someone every
                // time: one "new follower" per follower per day.
                const alreadyNotified = await Notification.exists({
                    user: targetUser._id,
                    type: 'new_follower',
                    'metadata.fromUserId': currentUser._id,
                    createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
                }).session(session);

                if (!alreadyNotified) notified = targetUser._id;
                if (!alreadyNotified) await Notification.create([{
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

            // Counted inside the transaction so the numbers the client renders
            // match the write that just happened.
            const [followersCount, followingCount] = await Promise.all([
                Follow.countDocuments({ following: targetUser._id }).session(session),
                Follow.countDocuments({ follower: currentUser._id }).session(session),
            ]);

            return { isFollowing, followersCount, followingCount, notified };
        });
        const { notified, ...body } = result;
        if (notified) pushSoon([notified]);

        if (currentUser?._id) {
            revalidateSuggestions(currentUser._id.toString());
        }

        return NextResponse.json(body);
    } catch (error) {
        console.error('Follow error:', error);
        return handleApiError(error as any, 'Failed to update follow status');
    }
}
