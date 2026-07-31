import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import Follow from '@/lib/models/Follow';
import { shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { findUserByUsername } from '@/lib/api/user-lookup';
import { rateLimitGuard } from '@/lib/rate-limit';

// Public endpoint with no paging parameters — see the matching cap in the
// followers route. Kept as a local constant so the two stay independently
// tunable rather than coupled through a shared module.
const FOLLOW_LIST_LIMIT = 100;

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:following', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();
        const currentUser = await getAuthUser(request);
        const params = await context.params;
        const { username } = params;

        const user = await findUserByUsername(username, '_id moderation role visibility');

        if (!user || shouldHideUserFromPublic(user)) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // One extra row is the "is there a next page?" probe, and is dropped below.
        const followDocs = await Follow.find({ follower: user._id })
            .populate('following', 'username displayName avatar bio moderation role visibility')
            .sort({ createdAt: -1 })
            .limit(FOLLOW_LIST_LIMIT + 1)
            .lean();

        const hasMore = followDocs.length > FOLLOW_LIST_LIMIT;

        const followingUsers = followDocs
            .slice(0, FOLLOW_LIST_LIMIT)
            .map((doc: any) => doc.following)
            .filter((candidate: any) => !shouldHideUserFromPublic(candidate));

        const followingIds = followingUsers.map((u: any) => u._id.toString());

        let followingSet = new Set<string>();
        if (currentUser) {
            const currentFollowingDocs = await Follow.find({
                follower: currentUser._id,
                following: { $in: followingIds }
            }).select('following').lean();

            if (currentFollowingDocs.length > 0) {
                followingSet = new Set(currentFollowingDocs.map((d: any) => d.following.toString()));
            }
        }

        const following = followingUsers.map((u: any) => ({
            _id: u._id,
            username: u.username,
            displayName: u.displayName,
            avatar: u.avatar,
            bio: u.bio,
            isFollowing: followingSet.has(u._id.toString())
        }));

        return NextResponse.json({
            following,
            hasMore
        }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });

    } catch (error: any) {
        console.error('Get following error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch following' },
            { status: 500 }
        );
    }
}
