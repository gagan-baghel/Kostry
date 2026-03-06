import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import Follow from '@/lib/models/Follow';
import { shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { findUserByUsername } from '@/lib/api/user-lookup';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        await connectDB();
        const currentUser = await getAuthUser(request);
        const params = await context.params;
        const { username } = params;

        const user = await findUserByUsername(username, '_id clerkUserId moderation role visibility');

        if (!user || shouldHideUserFromPublic(user)) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        const followDocs = await Follow.find({ follower: user._id })
            .populate('following', 'username displayName avatar bio clerkUserId moderation role visibility')
            .lean();

        const followingUsers = followDocs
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
            following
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
