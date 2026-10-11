import { describe, expect, it } from 'vitest';
import MergeRequest from '@/lib/models/MergeRequest';

describe('pending submission uniqueness', () => {
    it('enforces one pending request per submitter, story and parent', () => {
        expect(MergeRequest.schema.indexes()).toContainEqual([
            { story: 1, targetParent: 1, submitter: 1 },
            expect.objectContaining({ unique: true, partialFilterExpression: { status: 'pending' } }),
        ]);
    });
});
