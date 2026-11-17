import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
    session: { id: 'transaction' },
    existing: null as { _id: string } | null,
    create: vi.fn(),
    remove: vi.fn(),
    storyUpdate: vi.fn(),
    chapterUpdate: vi.fn(),
}));
vi.mock('@/lib/api/transaction', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/lib/api/transaction')>();
    return { ...original, runInTransaction: (callback: (session: unknown) => unknown) => callback(mocks.session) };
});
vi.mock('@/lib/models/Like', () => ({
    default: {
        findOne: () => ({ session: () => Promise.resolve(mocks.existing) }),
        create: mocks.create,
        deleteOne: () => ({ session: mocks.remove }),
    },
}));
vi.mock('@/lib/models/Story', () => ({ default: { updateOne: mocks.storyUpdate } }));
vi.mock('@/lib/models/Chapter', () => ({ default: { updateOne: mocks.chapterUpdate } }));
import { EngagementService } from '@/lib/services/EngagementService';

beforeEach(() => {
    vi.clearAllMocks();
    mocks.existing = null;
    vi.spyOn(EngagementService, 'ensureStoryExists').mockResolvedValue({ _id: 'story' } as never);
    vi.spyOn(EngagementService, 'ensureChapterExists').mockResolvedValue({ _id: 'chapter' } as never);
});
afterEach(() => vi.restoreAllMocks());

describe('transactional desired-state likes', () => {
    it('creates the like and updates its counter in the same session', async () => {
        expect(await EngagementService.setLike('user', 'story', 'story', true)).toBe(true);
        expect(mocks.create).toHaveBeenCalledWith([{ user: 'user', targetType: 'story', target: 'story' }], {
            session: mocks.session,
        });
        expect(mocks.storyUpdate.mock.calls[0][2]).toEqual({ session: mocks.session, updatePipeline: true });
    });
    it('makes repeated desired-state likes a no-op', async () => {
        mocks.existing = { _id: 'like' };
        expect(await EngagementService.setLike('user', 'story', 'story', true)).toBe(true);
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.storyUpdate).not.toHaveBeenCalled();
    });
    it('makes removing an absent like a no-op', async () => {
        expect(await EngagementService.setLike('user', 'story', 'story', false)).toBe(false);
        expect(mocks.remove).not.toHaveBeenCalled();
        expect(mocks.storyUpdate).not.toHaveBeenCalled();
    });
    it('deletes chapter likes and updates the counter in the same session', async () => {
        mocks.existing = { _id: 'like' };
        expect(await EngagementService.setLike('user', 'chapter', 'chapter', false)).toBe(false);
        expect(mocks.remove).toHaveBeenCalledWith(mocks.session);
        expect(mocks.chapterUpdate.mock.calls[0][2].session).toBe(mocks.session);
    });
    it('rejects hidden targets without writing', async () => {
        vi.mocked(EngagementService.ensureStoryExists).mockResolvedValue(null);
        await expect(EngagementService.setLike('user', 'story', 'story', true)).rejects.toMatchObject({ status: 404 });
        expect(mocks.create).not.toHaveBeenCalled();
    });
});
