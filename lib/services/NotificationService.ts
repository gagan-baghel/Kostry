// The viewer's notification inbox: list (marking it read) and clear.

import type { Types } from 'mongoose';
import Notification from '@/lib/models/Notification';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import type { AuthUser } from '@/lib/middleware/auth';
import { encodeDateCursor, parseDateCursor } from '@/lib/api/cursor';
import { getFollowingSet } from '@/lib/services/UserQueryService';

type Actor = { _id: Types.ObjectId; username?: string; displayName?: string; avatar?: string };

async function slugsById(model: typeof Story | typeof Chapter, ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const docs = await (model as typeof Story)
        .find({ _id: { $in: ids } })
        .select('_id slug')
        .lean();
    return new Map(docs.map((doc) => [doc._id.toString(), doc.slug]));
}

/**
 * A page of the viewer's notifications, newest first, with the acting user,
 * whether the viewer follows them back, and story/chapter slugs for links.
 *
 * Opening the first page is reading it: everything unread is marked read, while
 * the returned rows keep their old `read` value so the page can highlight what
 * is new. `peek` (the service worker fetching text for a push) is not a read.
 */
export async function listNotifications(
    user: AuthUser,
    params: { limit: number; cursor: string | null; peek: boolean },
) {
    const query: Record<string, unknown> = { user: user._id };
    const cursor = parseDateCursor(params.cursor);
    if (cursor) {
        const cursorDate = new Date(cursor.createdAt);
        query.$or = [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, _id: { $lt: cursor._id } }];
    }

    const notifications = await Notification.find(query)
        .select('type title message read createdAt metadata')
        .populate<{
            metadata?: { promotedBy?: Actor; fromUserId?: Actor; storyId?: Types.ObjectId; chapterId?: Types.ObjectId };
        }>([
            { path: 'metadata.promotedBy', select: 'username displayName avatar' },
            { path: 'metadata.fromUserId', select: 'username displayName avatar' },
        ])
        .sort({ createdAt: -1, _id: -1 })
        .limit(params.limit)
        .lean();

    if (!params.cursor && !params.peek && notifications.some((n) => !n.read)) {
        // No timestamps: the TTL index is on updatedAt, and reading must not extend retention.
        await Notification.updateMany({ user: user._id, read: false }, { $set: { read: true } }, { timestamps: false });
    }

    const idsOf = (pick: (n: (typeof notifications)[number]) => unknown) =>
        notifications.map(pick).filter(Boolean).map(String);
    const actorOf = (n: (typeof notifications)[number]) => n.metadata?.fromUserId || n.metadata?.promotedBy || null;
    const actorIds = idsOf((n) => actorOf(n)?._id);

    const [storySlugs, chapterSlugs, following] = await Promise.all([
        slugsById(
            Story,
            idsOf((n) => n.metadata?.storyId),
        ),
        slugsById(
            Chapter,
            idsOf((n) => n.metadata?.chapterId),
        ),
        getFollowingSet(user._id, actorIds),
    ]);

    const last = notifications[notifications.length - 1];
    return {
        notifications: notifications.map((n) => {
            const actor = actorOf(n);
            const storyId = n.metadata?.storyId?.toString();
            const chapterId = n.metadata?.chapterId?.toString();
            return {
                _id: n._id.toString(),
                type: n.type,
                from: actor ? { ...actor, isFollowing: following.has(actor._id.toString()) } : null,
                read: n.read ?? false,
                createdAt: n.createdAt,
                title: n.title,
                message: n.message,
                metadata: {
                    ...n.metadata,
                    storySlug: storyId ? storySlugs.get(storyId) : undefined,
                    chapterSlug: chapterId ? chapterSlugs.get(chapterId) : undefined,
                },
            };
        }),
        pagination: { nextCursor: last ? encodeDateCursor(last) : null },
    };
}

export async function clearNotifications(user: AuthUser) {
    await Notification.deleteMany({ user: user._id });
}

/** Unread count for the nav badge, capped so a backlog never costs a full count. */
export function countUnread(userId: Types.ObjectId, cap: number) {
    return Notification.countDocuments({ user: userId, read: false }, { limit: cap });
}
