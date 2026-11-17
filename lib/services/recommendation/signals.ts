// Signals the rest of the app writes into the viewer's per-story interaction record.

import StoryInteraction from '@/lib/models/StoryInteraction';
import { oid } from './shared';

export type ReadSignal = 'view' | 'chapter' | 'dwell';

export async function recordReadSignal(userId: unknown, storyId: unknown, kind: ReadSignal) {
    const field = kind === 'view' ? 'views' : kind === 'chapter' ? 'chapterReads' : 'dwells';
    await StoryInteraction.updateOne(
        { user: oid(userId), story: oid(storyId) },
        { $inc: { [field]: 1 }, $set: { lastReadAt: new Date() } },
        { upsert: true },
    );
}

export async function setNotInterested(userId: unknown, storyId: unknown, value: boolean) {
    await StoryInteraction.updateOne(
        { user: oid(userId), story: oid(storyId) },
        { $set: { notInterestedAt: value ? new Date() : null } },
        { upsert: value },
    );
}
