import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import Follow from '@/lib/models/Follow';
import { shouldHideUserFromPublic } from '@/lib/utils/anonymization';
import { findUserByUsername } from '@/lib/api/user-lookup';
import { rateLimitGuard } from '@/lib/rate-limit';
import { isValidObjectId } from '@/lib/api/validation';
import { takePage } from '@/lib/api/paginate';

// An unbounded find() hands anyone the entire follower list of the most-followed
// account in one response, every row populated with its user document. A page is
// the fix for that — but the whole list still has to be reachable, so the page
// carries a cursor rather than stopping at an arbitrary ceiling.
const FOLLOW_PAGE_SIZE = 50;

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ username: string }> }
) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'users:followers', limit: 60, windowMs: 60_000 },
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

        // Keyset pagination: everything older than the last row of the previous
        // page. Unlike an offset, this stays correct while the list grows under
        // the reader — new followers land at the head and never shift a page
        // that has already been served.
        const cursor = request.nextUrl.searchParams.get('cursor');
        if (cursor && !isValidObjectId(cursor)) {
            return NextResponse.json({ error: 'cursor is invalid' }, { status: 400 });
        }

        const query: Record<string, unknown> = { following: user._id };
        if (cursor) query._id = { $lt: cursor };

        // One extra row is the "is there a next page?" probe, and is dropped below.
        const followDocs = await Follow.find(query)
            .populate('follower', 'username displayName avatar bio moderation role visibility')
            .sort({ _id: -1 })
            .limit(FOLLOW_PAGE_SIZE + 1)
            .lean();

        const { pageDocs, hasMore, nextCursor } = takePage(followDocs, FOLLOW_PAGE_SIZE);

        const followerUsers = pageDocs
            .map((doc: any) => doc.follower)
            .filter((candidate: any) => !shouldHideUserFromPublic(candidate));

        const followerIds = followerUsers.map((u: any) => u._id.toString());

        let followingSet = new Set<string>();
        if (currentUser) {
            const currentFollowingDocs = await Follow.find({
                follower: currentUser._id,
                following: { $in: followerIds }
            }).select('following').lean();

            if (currentFollowingDocs.length > 0) {
                followingSet = new Set(currentFollowingDocs.map((d: any) => d.following.toString()));
            }
        }

        const followers = followerUsers.map((u: any) => ({
            _id: u._id,
            username: u.username,
            displayName: u.displayName,
            avatar: u.avatar,
            bio: u.bio,
            isFollowing: followingSet.has(u._id.toString())
        }));

        return NextResponse.json({
            followers,
            hasMore,
            nextCursor
        }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });

    } catch (error: any) {
        console.error('Get followers error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch followers' },
            { status: 500 }
        );
    }
}
