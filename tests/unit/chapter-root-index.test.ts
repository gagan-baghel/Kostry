import { describe, expect, it } from 'vitest';
import Chapter from '@/lib/models/Chapter';
import mongoose from 'mongoose';

// A story has exactly one first chapter; branching starts at chapter 2. The route
// guards can be raced, so the constraint lives in the unique partial index — if it
// ever gets dropped, duplicate roots become possible again.
describe('one root chapter per story', () => {
    const rootIndex = () =>
        Chapter.schema
            .indexes()
            .find(
                ([keys, options]) =>
                    Object.keys(keys).length === 1 &&
                    keys.story === 1 &&
                    options?.unique === true &&
                    options?.partialFilterExpression?.parentChapter === null,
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

    // The seeded stories had a "1.1" hanging off the root with baseChapterNumber 1:
    // one root in the index's eyes, two chapter 1s in the reader's.
    describe('only the root may be chapter 1', () => {
        const base = {
            story: new mongoose.Types.ObjectId(),
            author: new mongoose.Types.ObjectId(),
            branchOwner: new mongoose.Types.ObjectId(),
            title: 't',
            slug: 's',
            content: 'c',
            branchType: 'canonical',
        };
        const check = (parentChapter: mongoose.Types.ObjectId | null, n: number) =>
            new Chapter({
                ...base,
                parentChapter,
                baseChapterNumber: n,
                chapterNumber: String(n),
                branchId: String(n),
            }).validate();

        it('accepts a parentless chapter 1', () => expect(check(null, 1)).resolves.toBeUndefined());
        it('accepts a child numbered 2', () =>
            expect(check(new mongoose.Types.ObjectId(), 2)).resolves.toBeUndefined());
        it('rejects a child numbered 1', () =>
            expect(check(new mongoose.Types.ObjectId(), 1)).rejects.toThrow(/root chapter/));
        it('rejects a parentless chapter 2', () => expect(check(null, 2)).rejects.toThrow(/root chapter/));
    });
});
