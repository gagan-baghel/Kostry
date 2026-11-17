import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import {
    encodeDateCursor,
    encodeStoryCursor,
    parseDateCursor,
    parseStoryCursor,
    type SortField,
} from '@/lib/api/cursor';
import { clampInt } from '@/lib/api/paginate';

describe('clampInt', () => {
    it('clamps, and falls back on missing or junk input', () => {
        expect(clampInt('500', 1, 50, 20)).toBe(50);
        expect(clampInt('0', 1, 50, 20)).toBe(1);
        expect(clampInt(null, 1, 50, 20)).toBe(20);
        expect(clampInt('abc', 1, 50, 20)).toBe(20);
    });
});

describe('cursors', () => {
    const _id = new Types.ObjectId();
    const createdAt = new Date('2026-01-02T03:04:05.000Z');

    it('round-trips a story cursor for the trending sort', () => {
        const fields: SortField[] = [
            { field: 'stats.totalLikes', dir: -1 },
            { field: 'stats.totalReads', dir: -1 },
            { field: 'createdAt', dir: -1 },
            { field: '_id', dir: -1 },
        ];
        const raw = encodeStoryCursor({ _id, createdAt, stats: { totalLikes: 3, totalReads: 9 } } as never, fields);
        expect(
            parseStoryCursor(
                raw,
                fields.map((f) => f.field),
            ),
        ).toEqual({
            _id: _id.toString(),
            values: {
                'stats.totalLikes': 3,
                'stats.totalReads': 9,
                createdAt: createdAt.toISOString(),
                _id: _id.toString(),
            },
        });
    });

    it('round-trips a date cursor', () => {
        expect(parseDateCursor(encodeDateCursor({ _id, createdAt }))).toEqual({
            createdAt: createdAt.toISOString(),
            _id: _id.toString(),
        });
    });
});
