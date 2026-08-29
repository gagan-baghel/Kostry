import { describe, expect, it } from 'vitest';
import Chapter from '@/lib/models/Chapter';

// A story has exactly one first chapter; branching starts at chapter 2. The route
// guards can be raced, so the constraint lives in the unique partial index — if it
// ever gets dropped, duplicate roots become possible again.
describe('one root chapter per story', () => {
    it('declares a unique partial index on story for root chapters', () => {
        const rootIndex = Chapter.schema.indexes().find(
            ([keys, options]) =>
                Object.keys(keys).length === 1 &&
                keys.story === 1 &&
                options?.unique === true &&
                options?.partialFilterExpression?.parentChapter === null
        );

        expect(rootIndex).toBeDefined();
    });
});
