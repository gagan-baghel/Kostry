import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { canonicalBranchNumber, childBranchId, fanfictionBranchNumber } from '@/lib/utils/branching';

describe('childBranchId', () => {
    it('is the parent id, the kind and the counter', () => {
        const parent = '507f1f77bcf86cd799439011';
        expect(childBranchId(parent, 'canonical', 2)).toBe(`${parent}:c2`);
        expect(childBranchId(new Types.ObjectId(parent), 'fanfiction', 1)).toBe(`${parent}:f1`);
    });

    // Labels repeat across parents ("3.1" is the 2nd canonical child of "2" AND
    // the 1st of "2.1"), which is what used to collide on the unique
    // { story, branchId } index. The id must not.
    it('stays unique across a tree whose labels collide', () => {
        type Node = { id: string; chapterNumber: string; baseChapterNumber: number };
        const ids = new Set<string>();
        const labels: string[] = [];
        let frontier: Node[] = [{ id: new Types.ObjectId().toString(), chapterNumber: '1', baseChapterNumber: 1 }];

        for (let depth = 0; depth < 3; depth += 1) {
            const next: Node[] = [];
            for (const parent of frontier) {
                const kids = [
                    ...[1, 2, 3].map((i) => ({
                        label: canonicalBranchNumber(parent, i),
                        id: childBranchId(parent.id, 'canonical', i),
                    })),
                    ...[1, 2].map((i) => ({
                        label: fanfictionBranchNumber(parent, i),
                        id: childBranchId(parent.id, 'fanfiction', i),
                    })),
                ];
                for (const kid of kids) {
                    expect(ids.has(kid.id)).toBe(false);
                    ids.add(kid.id);
                    labels.push(kid.label.chapterNumber);
                    next.push({ id: new Types.ObjectId().toString(), ...kid.label });
                }
            }
            frontier = next;
        }

        expect(ids.size).toBe(labels.length);
        // The labels alone would have collided — that is the bug this guards.
        expect(new Set(labels).size).toBeLessThan(labels.length);
    });
});
