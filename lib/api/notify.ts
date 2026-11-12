import type mongoose from 'mongoose';
import { after } from 'next/server';

type NotificationDoc = {
    user: mongoose.Types.ObjectId;
    type: string;
    title: string;
    message: string;
    read?: boolean;
    metadata?: Record<string, unknown>;
};

/**
 * Insert notifications without ever failing the caller.
 *
 * Every write path that notifies someone had its own copy of "dynamically
 * import the model, insert, swallow the error, log it" — seven of them, each
 * with a slightly different log line and one of them missing the `read: false`
 * default. The rule they were all expressing is the same and worth stating
 * once: a chapter is not un-deleted because a notification insert failed, so
 * this never throws.
 *
 * The model is imported lazily to keep the previous behaviour: these routes are
 * on the write path and the Notification model is not otherwise needed there.
 */
export async function notifyBestEffort(
    docs: NotificationDoc[],
    context: string
): Promise<void> {
    if (docs.length === 0) return;

    try {
        const Notification = (await import('@/lib/models/Notification')).default;
        await Notification.insertMany(
            docs.map((doc) => ({ read: false, ...doc }))
        );
        pushSoon(docs.map((doc) => doc.user));
    } catch (error) {
        console.error(`Failed to send notifications (${context}, non-blocking):`, error);
    }
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * For pings that repeat easily (like / unlike / like again): at most one per
 * actor, type and target per day. Same best-effort contract as above.
 */
export async function notifyOncePerDay(doc: NotificationDoc, context: string): Promise<void> {
    try {
        const Notification = (await import('@/lib/models/Notification')).default;
        const recent: Record<string, unknown> = {
            user: doc.user,
            type: doc.type,
            'metadata.fromUserId': doc.metadata?.fromUserId,
            ...(doc.metadata?.chapterId
                ? { 'metadata.chapterId': doc.metadata.chapterId }
                : { 'metadata.storyId': doc.metadata?.storyId }),
            createdAt: { $gte: new Date(Date.now() - ONE_DAY_MS) },
        };
        if (await Notification.exists(recent)) return;
    } catch (error) {
        console.error(`Failed to check for a recent notification (${context}, non-blocking):`, error);
        return;
    }
    await notifyBestEffort([doc], context);
}

/**
 * Wake the recipients' devices once the response has gone out, so a slow push
 * service never delays the write that caused it. Outside a request (scripts,
 * tests) there is no response to wait for, so it just runs.
 */
export function pushSoon(userIds: unknown[]): void {
    const send = async () => (await import('@/lib/push')).pushToUsers(userIds);
    try {
        after(send);
    } catch {
        void send();
    }
}

// ponytail: followers are notified inline, newest 5000 only. An author past
// that needs a queue-backed fan-out; the Following feed still covers everyone.
const MAX_FOLLOWER_FANOUT = 5000;
const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Tell an author's followers they published. At most one fan-out per author
 * and type per hour: someone posting ten chapters in a sitting sends one ping,
 * not ten. Followers who muted the author are skipped, as in their feed.
 */
export async function notifyFollowers(
    author: { _id: mongoose.Types.ObjectId; displayName?: string; username?: string },
    doc: Pick<NotificationDoc, 'type' | 'message' | 'metadata'>,
    exclude: unknown[] = []
): Promise<void> {
    try {
        const Notification = (await import('@/lib/models/Notification')).default;
        const recent: Record<string, unknown> = {
            type: doc.type,
            'metadata.fromUserId': author._id,
            createdAt: { $gte: new Date(Date.now() - ONE_HOUR_MS) },
        };
        if (await Notification.exists(recent)) return;

        const Follow = (await import('@/lib/models/Follow')).default;
        const User = (await import('@/lib/models/User')).default;
        const follows = await Follow.find({ following: author._id })
            .sort({ _id: -1 })
            .limit(MAX_FOLLOWER_FANOUT)
            .select('follower')
            .lean();
        if (follows.length === 0) return;

        const followerIds = follows.map((follow) => follow.follower);
        const muted = await User.distinct('_id', { _id: { $in: followerIds }, mutedAuthors: author._id });
        const skip = new Set([...muted, ...exclude, author._id].map(String));

        await notifyBestEffort(
            followerIds
                .filter((id) => !skip.has(String(id)))
                .map((user) => ({
                    user,
                    type: doc.type,
                    title: author.displayName || author.username || 'An author you follow',
                    message: doc.message,
                    metadata: { ...doc.metadata, fromUserId: author._id },
                })),
            `followers: ${doc.type}`
        );
    } catch (error) {
        console.error(`Failed to notify followers (${doc.type}, non-blocking):`, error);
    }
}
