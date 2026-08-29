import { describe, expect, it } from 'vitest';
import Chapter from '@/lib/models/Chapter';

// A story has exactly one first chapter; branching starts at chapter 2. The route
// guards can be raced, so the constraint lives in the unique partial index — if it
// ever gets dropped, duplicate roots become possible again.
describe('one root chapter per story', () => {
    const rootIndex = () => Chapter.schema.indexes().find(
        ([keys, options]) =>
            Object.keys(keys).length === 1 &&
            keys.story === 1 &&
            options?.unique === true &&
            options?.partialFilterExpression?.parentChapter === null
    );

    it('declares a unique partial index on story for root chapters', () => {
        expect(rootIndex()).toBeDefined();
    });

    // Without an explicit name Mongoose calls this `story_1`, which collides with
    // the legacy plain `story_1` still present in the deployed database. MongoDB
    // then refuses the build with IndexKeySpecsConflict and autoIndex only logs
    // it — so the constraint quietly would not exist. It did not, until this name
    // was added.
    it('names the index so it cannot collide with the legacy story_1', () => {
        const [, options] = rootIndex()!;
        expect(options?.name).toBe('story_1_root_unique');
    });
});
