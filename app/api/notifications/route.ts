import { handleApiError } from '@/lib/api/handle-api-error';
import { parseDateCursor } from '@/lib/api/cursor';
// File: app/api/notifications/route.ts
// Purpose: Retrieves and clears user notifications.
// Working: GET returns populated notifications for the authenticated user; DELETE clears all notifications.
// Used by: Notification UI components to display and manage user alerts.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import Notification from '@/lib/models/Notification';
import { rateLimitGuard } from '@/lib/rate-limit';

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
        const parsedLimit = parseInt(searchParams.get('limit') || '20', 10);
        const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20;
        const cursor = searchParams.get('cursor');

        const query: any = { user: user._id };
        const cursorData = parseDateCursor(cursor);
        if (cursorData?.createdAt) {
            const cursorDate = new Date(cursorData.createdAt);
            query.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: cursorData._id } },
            ];
        }

        const notifications = await Notification.find(query)
            .select('type title message read createdAt metadata')
            .populate('metadata.promotedBy', 'username displayName avatar')
            .populate('metadata.fromUserId', 'username displayName avatar')
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();

        // Opening the list is reading it. The rows above keep their old `read`
        // value so the page can still highlight what is new. No timestamps:
        // the TTL index is on updatedAt, and reading must not extend retention.
        // `peek` is the service worker fetching text for a push: not a read.
        if (!cursor && !searchParams.has('peek') && notifications.some((n: any) => !n.read)) {
            await Notification.updateMany(
                { user: user._id, read: false },
                { $set: { read: true } },
                { timestamps: false }
            );
        }

        const storyIds = notifications
            .map((n: any) => n.metadata?.storyId)
            .filter(Boolean)
            .map((id: any) => id.toString());
        const chapterIds = notifications
            .map((n: any) => n.metadata?.chapterId)
            .filter(Boolean)
            .map((id: any) => id.toString());

        let storySlugById = new Map<string, string>();
        let chapterSlugById = new Map<string, string>();

        if (storyIds.length > 0) {
            const Story = (await import('@/lib/models/Story')).default;
            const stories = await Story.find({ _id: { $in: storyIds } })
                .select('_id slug')
                .lean();
            storySlugById = new Map(stories.map((s: any) => [s._id.toString(), s.slug]));
        }

        if (chapterIds.length > 0) {
            const Chapter = (await import('@/lib/models/Chapter')).default;
            const chapters = await Chapter.find({ _id: { $in: chapterIds } })
                .select('_id slug')
                .lean();
            chapterSlugById = new Map(chapters.map((c: any) => [c._id.toString(), c.slug]));
        }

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
            const storyId = n.metadata?.storyId?.toString();
            const chapterId = n.metadata?.chapterId?.toString();
            const storySlug = storyId ? storySlugById.get(storyId) : undefined;
            const chapterSlug = chapterId ? chapterSlugById.get(chapterId) : undefined;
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
                metadata: {
                    ...n.metadata,
                    storySlug,
                    chapterSlug,
                },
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
        return handleApiError(error, 'Failed to fetch notifications');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'notifications:clear', limit: 20, windowMs: 60_000 },
            'Too many clear requests. Please slow down.'
        );
        if (limited) return limited;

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
        return handleApiError(error, 'Failed to clear notifications');
    }
}
