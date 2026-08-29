import type mongoose from 'mongoose';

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
    } catch (error) {
        console.error(`Failed to send notifications (${context}, non-blocking):`, error);
    }
}
