import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import Follow from '@/lib/models/Follow';
import { getAuthUser } from '@/lib/middleware/auth';
import { getPublicUserVisibilityFilter } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

function escapeRegExp(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: NextRequest) {
    try {
        // Unauthenticated, and the query below is a leading-wildcard regex over
        // username + displayName — no index can serve it, so every call is a
        // collection scan. Without a limit this is a cheap DoS and a user
        // enumeration oracle. 30/min still covers type-ahead search.
        const limited = await rateLimitGuard(
            request,
            { key: 'users:search', limit: 30, windowMs: 60_000 },
            'Too many searches. Please slow down.'
        );
        if (limited) return limited;

        await connectDB();

        const { searchParams } = new URL(request.url);
        const q = (searchParams.get('q') || '').trim();
        const parsedLimit = parseInt(searchParams.get('limit') || '10', 10);
        const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 20) : 10;

        if (!q) {
            return NextResponse.json({ users: [] }, {
                headers: {
                    'Cache-Control': 'no-store',
                },
            });
        }

        const currentUser = await getAuthUser(request);
        const regex = new RegExp(escapeRegExp(q), 'i');

        const query: any = {
            $or: [
                { username: { $regex: regex } },
                { displayName: { $regex: regex } }
            ],
            ...getPublicUserVisibilityFilter(),
        };

        if (currentUser?._id) {
            query._id = { $ne: currentUser._id };
        }

        const users = await User.find(query)
            .select('_id username displayName avatar')
            .limit(limit)
            .lean();

        let followingSet = new Set<string>();
        if (currentUser?._id && users.length > 0) {
            const ids = users.map((u: any) => u._id);
            const followDocs = await Follow.find({
                follower: currentUser._id,
                following: { $in: ids }
            }).select('following').lean();
            followingSet = new Set(followDocs.map((doc: any) => doc.following.toString()));
        }

        const results = users.map((u: any) => ({
            _id: u._id.toString(),
            username: u.username,
            displayName: u.displayName,
            avatar: u.avatar,
            isFollowing: followingSet.has(u._id.toString())
        }));

        return NextResponse.json({ users: results }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });
    } catch (error: any) {
        console.error('User search error:', error);
        return NextResponse.json(
            { error: 'Failed to search users' },
            { status: 500 }
        );
    }
}
