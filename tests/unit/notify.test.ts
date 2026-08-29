import { describe, expect, it, vi } from 'vitest';

const insertMany = vi.fn();
vi.mock('@/lib/models/Notification', () => ({ default: { insertMany } }));

const { notifyBestEffort } = await import('@/lib/api/notify');

/**
 * A chapter is not un-deleted because a notification insert failed. Every write
 * path relies on that, so it is pinned here rather than re-argued per route.
 */
describe('notifyBestEffort', () => {
    it('swallows an insert failure instead of failing the write', async () => {
        insertMany.mockRejectedValueOnce(new Error('mongo down'));

        await expect(
            notifyBestEffort([{ user: 'u1' as any, type: 't', title: 'x', message: 'y' }], 'test')
        ).resolves.toBeUndefined();
    });

    it('skips the query entirely when there is nobody to notify', async () => {
        insertMany.mockClear();
        await notifyBestEffort([], 'test');
        expect(insertMany).not.toHaveBeenCalled();
    });

    it('defaults every notification to unread', async () => {
        insertMany.mockClear().mockResolvedValueOnce([]);
        await notifyBestEffort([{ user: 'u1' as any, type: 't', title: 'x', message: 'y' }], 'test');

        expect(insertMany).toHaveBeenCalledWith([
            expect.objectContaining({ read: false }),
        ]);
    });
});
