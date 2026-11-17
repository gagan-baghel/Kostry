import { describe, expect, it } from 'vitest';
import { takePage } from '@/lib/api/paginate';

const rows = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => ({ _id: `id${i + offset}` }));

describe('takePage', () => {
    it('reports no further pages when the probe row never arrived', () => {
        const short = takePage(rows(3), 50);
        expect(short.pageDocs).toHaveLength(3);
        expect(short.hasMore).toBe(false);
        expect(short.nextCursor).toBeNull();

        // Exactly a full page and nothing behind it: the probe is what proves
        // there is more, so a page of exactly pageSize is still the last one.
        const exact = takePage(rows(50), 50);
        expect(exact.pageDocs).toHaveLength(50);
        expect(exact.hasMore).toBe(false);
        expect(exact.nextCursor).toBeNull();
    });

    it('drops the probe row and cursors from the last row the caller keeps', () => {
        const page = takePage(rows(51), 50);

        expect(page.hasMore).toBe(true);
        expect(page.pageDocs).toHaveLength(50);
        // id50 is the probe. Cursoring from it would skip it on the next page.
        expect(page.pageDocs.at(-1)?._id).toBe('id49');
        expect(page.nextCursor).toBe('id49');
    });

    it('survives an empty result without inventing a cursor', () => {
        const empty = takePage([], 50);
        expect(empty.pageDocs).toEqual([]);
        expect(empty.hasMore).toBe(false);
        expect(empty.nextCursor).toBeNull();
    });

    it('walks the whole list without skipping or repeating a row', () => {
        const all = rows(120);
        const seen: string[] = [];
        let offset = 0;

        // Mimics the route: fetch pageSize + 1 starting after the cursor.
        for (let guard = 0; guard < 10; guard += 1) {
            const page = takePage(all.slice(offset, offset + 51), 50);
            seen.push(...page.pageDocs.map((d) => d._id));
            if (!page.hasMore) break;
            offset = all.findIndex((d) => d._id === page.nextCursor) + 1;
        }

        expect(seen).toEqual(all.map((d) => d._id));
        expect(new Set(seen).size).toBe(120);
    });
});
