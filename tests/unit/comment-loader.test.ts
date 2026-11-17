import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadComments } from '@/lib/client/comment-loader';

afterEach(() => vi.unstubAllGlobals());

describe('comment pagination', () => {
    it('loads older parents and deduplicates overlapping pages', async () => {
        const fetcher = vi
            .fn()
            .mockResolvedValueOnce(
                Response.json({
                    comments: [{ _id: 'reply', parentComment: 'parent' }],
                    pagination: { nextCursor: 'older' },
                }),
            )
            .mockResolvedValueOnce(
                Response.json({
                    comments: [{ _id: 'reply', parentComment: 'parent' }, { _id: 'parent' }],
                    pagination: { nextCursor: null },
                }),
            );
        vi.stubGlobal('fetch', fetcher);
        const signal = new AbortController().signal;
        expect(await loadComments('/api/comments?targetId=story', signal)).toEqual([
            { _id: 'reply', parentComment: 'parent' },
            { _id: 'parent' },
        ]);
        // apiFetch combines the caller's signal with its timeout, so the signal passed on is a new one.
        expect(fetcher).toHaveBeenLastCalledWith(
            '/api/comments?targetId=story&cursor=older',
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
    });

    it('fails rather than looping forever on a repeated cursor', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockImplementation(async () => Response.json({ comments: [], pagination: { nextCursor: 'same' } })),
        );
        await expect(loadComments('/api/comments?targetId=story', new AbortController().signal)).rejects.toThrow(
            'pagination',
        );
    });
});
