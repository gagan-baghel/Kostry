import { describe, expect, it } from 'vitest';
import { parseDateCursor, parseStoryCursor } from '@/lib/api/cursor';
import { decodeFeedCursor } from '@/lib/utils/feed-ranking';

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const valid = { _id: '507f1f77bcf86cd799439011', createdAt: '2026-10-01T00:00:00.000Z' };

describe('cursor validation', () => {
    it('accepts a well-formed date cursor', () => expect(parseDateCursor(encode(valid))).toEqual(valid));
    it.each([null, [], {}, { ...valid, _id: { $ne: null } }, { ...valid, createdAt: 'invalid' }])(
        'rejects malformed date cursor %j',
        (value) => {
            expect(() => parseDateCursor(encode(value))).toThrow('Invalid pagination cursor');
        },
    );
    it('rejects missing sort fields', () => {
        expect(() => parseStoryCursor(encode({ _id: valid._id, values: valid }), ['stats.totalLikes'])).toThrow(
            'sort order',
        );
    });
    it('rejects operators in numeric cursor fields', () => {
        expect(() =>
            parseStoryCursor(encode({ _id: valid._id, values: { ...valid, 'stats.totalLikes': { $gt: 0 } } }), [
                'stats.totalLikes',
            ]),
        ).toThrow();
    });
    it.each([
        { s: null, p: null },
        { s: '0', p: '1' },
        { s: Date.now() + 1_000_000, p: 0 },
        { s: 0, p: 1e30 },
    ])('rejects invalid recommendation cursor %j', (value) => {
        expect(decodeFeedCursor(encode(value))).toBeNull();
    });
});
