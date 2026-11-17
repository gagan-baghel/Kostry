// Web push subscriptions: one row per browser endpoint, owned by whoever signed in last on it.

import type { Types } from 'mongoose';
import PushSubscription from '@/lib/models/PushSubscription';

const MAX_SUBSCRIPTIONS_PER_USER = 10;

/**
 * Saves this browser's endpoint for the user. Upserts by endpoint, so on a
 * shared browser nobody receives the previous user's pings, and keeps only the
 * newest few per user so old devices age out instead of piling up.
 */
export async function saveSubscription(userId: Types.ObjectId, endpoint: string) {
    await PushSubscription.updateOne({ endpoint }, { $set: { user: userId } }, { upsert: true });
    const stale = await PushSubscription.find({ user: userId })
        .sort({ updatedAt: -1 })
        .skip(MAX_SUBSCRIPTIONS_PER_USER)
        .select('_id')
        .lean();
    if (stale.length > 0) {
        await PushSubscription.deleteMany({ _id: { $in: stale.map((doc) => doc._id) } });
    }
}

export async function removeSubscription(userId: Types.ObjectId, endpoint: string) {
    await PushSubscription.deleteOne({ user: userId, endpoint });
}
