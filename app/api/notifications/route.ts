// File: app/api/notifications/route.ts
// Purpose: Retrieves and clears user notifications.
// Working: GET returns populated notifications for the authenticated user; DELETE clears all notifications.
// Used by: Notification UI components to display and manage user alerts.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import Notification from '@/lib/models/Notification';
import { checkRateLimit } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 50);
        const cursor = searchParams.get('cursor');

        const query: any = { user: user._id };
        const parseCursor = (raw: string | null) => {
            if (!raw) return null;
            try {
                const decoded = Buffer.from(raw, 'base64url').toString('utf8');
                return JSON.parse(decoded) as { createdAt: string; _id: string };
            } catch {
                return null;
            }
        };

        const cursorData = parseCursor(cursor);
        if (cursorData?.createdAt) {
            const cursorDate = new Date(cursorData.createdAt);
            query.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: cursorData._id } },
            ];
        }

        const notifications = await Notification.find(query)
            .populate('metadata.promotedBy', 'username displayName avatar')
            .populate('metadata.fromUserId', 'username displayName avatar')
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();

        const fromUserIds = notifications
            .map((n: any) => n.metadata?.fromUserId?._id || n.metadata?.promotedBy?._id)
            .filter(Boolean)
            .map((id: any) => id.toString());

        let followingSet = new Set<string>();
        if (fromUserIds.length > 0) {
            const Follow = (await import('@/lib/models/Follow')).default;
            const followDocs = await Follow.find({
                follower: user._id,
                following: { $in: fromUserIds }
            }).select('following').lean();
            followingSet = new Set(followDocs.map((doc: any) => doc.following.toString()));
        }

        const mappedNotifications = notifications.map((n: any) => {
            const fromUser = n.metadata?.fromUserId || n.metadata?.promotedBy || null;
            return {
                _id: n._id.toString(),
                type: n.type,
                from: fromUser
                    ? {
                        ...fromUser,
                        isFollowing: followingSet.has(fromUser._id.toString())
                    }
                    : null,
                read: n.read ?? false,
                createdAt: n.createdAt,
                title: n.title,
                message: n.message,
                metadata: n.metadata,
            };
        });

        const nextCursor = notifications.length > 0
            ? Buffer.from(JSON.stringify({
                createdAt: (notifications[notifications.length - 1] as any).createdAt?.toISOString?.() || (notifications[notifications.length - 1] as any).createdAt,
                _id: (notifications[notifications.length - 1] as any)._id.toString()
            })).toString('base64url')
            : null;

        return NextResponse.json({
            notifications: mappedNotifications,
            pagination: { nextCursor }
        }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });

    } catch (error: any) {
        console.error('Get notifications error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch notifications' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'notifications:clear',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many clear requests. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();
        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        // Clear all notifications
        await Notification.deleteMany({ user: user._id });

        return NextResponse.json({ message: 'Notifications cleared' }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });

    } catch (error: any) {
        console.error('Clear notifications error:', error);
        return NextResponse.json(
            { error: 'Failed to clear notifications' },
            { status: 500 }
        );
    }
}
