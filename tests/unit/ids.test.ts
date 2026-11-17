import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { sameId } from '@/lib/utils/ids';

describe('sameId', () => {
    const id = new Types.ObjectId();
    it('matches ObjectId, string and populated refs', () => {
        expect(sameId(id, id.toString())).toBe(true);
        expect(sameId({ _id: id }, id)).toBe(true);
    });
    it('rejects different or missing ids', () => {
        expect(sameId(id, new Types.ObjectId())).toBe(false);
        expect(sameId(null, null)).toBe(false);
        expect(sameId(undefined, id)).toBe(false);
    });
});
