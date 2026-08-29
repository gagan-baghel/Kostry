import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * Chapter slugs are unique per story, not globally — `{ story, slug }` is the
 * unique index, and pending submissions are slugged `<title>-pending` with no
 * story prefix, so two stories really can hold the same slug. The archive,
 * unarchive and delete routes used to resolve `{ slug }` unscoped and act on
 * whichever document came back first. These pin the resolver that replaced it.
 */

let candidates: Array<{ _id: string }> = [];

const chain = {
    select: () => chain,
    limit: () => chain,
    session: () => chain,
    lean: async () => candidates,
};

vi.mock('@/lib/models/Chapter', () => ({
    default: { find: () => chain },
}));

const { resolveChapterFilter } = await import('@/lib/api/chapter-lookup');
const { HttpError } = await import('@/lib/api/transaction');

const OID = '507f1f77bcf86cd799439011';

beforeEach(() => { candidates = []; });

describe('resolveChapterFilter', () => {
    it('uses an id directly without touching the collection', async () => {
        await expect(resolveChapterFilter(OID)).resolves.toEqual({ _id: OID });
    });

    it('scopes an id to the story when one is known', async () => {
        await expect(resolveChapterFilter(OID, { storyId: 'story1' }))
            .resolves.toEqual({ _id: OID, story: 'story1' });
    });

    it('a slug plus a story is unambiguous by construction', async () => {
        await expect(resolveChapterFilter('ch-two-pending', { storyId: 'story1' }))
            .resolves.toEqual({ slug: 'ch-two-pending', story: 'story1' });
    });

    it('resolves a slug that belongs to exactly one chapter', async () => {
        candidates = [{ _id: 'only' }];
        await expect(resolveChapterFilter('ch-two-pending')).resolves.toEqual({ _id: 'only' });
    });

    it('refuses to guess when a bare slug matches two stories', async () => {
        candidates = [{ _id: 'a' }, { _id: 'b' }];

        await expect(resolveChapterFilter('ch-two-pending')).rejects.toMatchObject({
            status: 400,
        });
        await expect(resolveChapterFilter('ch-two-pending')).rejects.toBeInstanceOf(HttpError);
    });

    it('404s an unknown slug rather than returning a filter that matches nothing', async () => {
        candidates = [];
        await expect(resolveChapterFilter('nope')).rejects.toMatchObject({ status: 404 });
    });
});
