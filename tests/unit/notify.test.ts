import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';

const insertMany = vi.fn();
const exists = vi.fn();
vi.mock('@/lib/models/Notification', () => ({ default: { insertMany, exists } }));

import { notifyBestEffort, notifyOncePerDay } from '@/lib/api/notify';

/**
 * A chapter is not un-deleted because a notification insert failed. Every write
 * path relies on that, so it is pinned here rather than re-argued per route.
 */
describe('notifyBestEffort', () => {
    it('swallows an insert failure instead of failing the write', async () => {
        insertMany.mockRejectedValueOnce(new Error('mongo down'));

        await expect(
            notifyBestEffort([{ user: new Types.ObjectId(), type: 't', title: 'x', message: 'y' }], 'test'),
        ).resolves.toBeUndefined();
    });

    it('skips the query entirely when there is nobody to notify', async () => {
        insertMany.mockClear();
        await notifyBestEffort([], 'test');
        expect(insertMany).not.toHaveBeenCalled();
    });

    it('defaults every notification to unread', async () => {
        insertMany.mockClear().mockResolvedValueOnce([]);
        await notifyBestEffort([{ user: new Types.ObjectId(), type: 't', title: 'x', message: 'y' }], 'test');

        expect(insertMany).toHaveBeenCalledWith([expect.objectContaining({ read: false })]);
    });
});

describe('notifyOncePerDay', () => {
    const like = {
        user: new Types.ObjectId(),
        type: 'chapter_liked',
        title: 'A',
        message: 'liked',
        metadata: { chapterId: 'c1', fromUserId: 'u1' },
    };

    it('does not ping again for like / unlike / like within a day', async () => {
        insertMany.mockClear();
        exists.mockResolvedValueOnce({ _id: 'n1' });
        await notifyOncePerDay(like, 'test');
        expect(insertMany).not.toHaveBeenCalled();
        expect(exists.mock.calls[0][0]).toMatchObject({
            user: like.user,
            type: 'chapter_liked',
            'metadata.chapterId': 'c1',
            'metadata.fromUserId': 'u1',
        });
    });

    it('sends the first one, and never throws when the lookup fails', async () => {
        insertMany.mockClear();
        exists.mockResolvedValueOnce(null);
        await notifyOncePerDay(like, 'test');
        expect(insertMany).toHaveBeenCalledTimes(1);

        exists.mockRejectedValueOnce(new Error('mongo down'));
        await expect(notifyOncePerDay(like, 'test')).resolves.toBeUndefined();
    });
});
