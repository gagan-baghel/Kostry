// File: app/api/notifications/route.ts
// Purpose: Retrieves and clears user notifications.
// Working: GET returns populated notifications for the authenticated user; DELETE clears all notifications.
// Used by: Notification UI components to display and manage user alerts.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import Notification from '@/lib/models/Notification';
import { csrfGuard } from '@/lib/csrf';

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

        const notifications = await Notification.find({ user: user._id })
            .populate('metadata.promotedBy', 'username displayName avatar')
            .populate('metadata.fromUserId', 'username displayName avatar')
            .sort({ createdAt: -1 })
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

        return NextResponse.json({
            notifications: mappedNotifications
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
        const csrfError = csrfGuard(request);
        if (csrfError) return csrfError;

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
