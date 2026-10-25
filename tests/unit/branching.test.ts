import { describe, expect, it } from 'vitest';
import { canonicalBranchNumber, fanfictionBranchNumber, toBase26 } from '@/lib/utils/branching';

// toBase26 converts 0-indexed counter to Excel-style column names (A, B, ..., Z, AA, AB, ...)
describe('toBase26', () => {
    it('converts single-digit values correctly', () => {
        expect(toBase26(0)).toBe('A');
        expect(toBase26(1)).toBe('B');
        expect(toBase26(25)).toBe('Z');
    });

    it('wraps around to two-letter codes after Z', () => {
        expect(toBase26(26)).toBe('AA');
        expect(toBase26(27)).toBe('AB');
        expect(toBase26(51)).toBe('AZ');
        expect(toBase26(52)).toBe('BA');
    });

    it('handles large indices', () => {
        expect(toBase26(701)).toBe('ZZ');
        expect(toBase26(702)).toBe('AAA');
    });

    it('produces unique values for a realistic fanfiction range', () => {
        const seen = new Set<string>();
        for (let i = 0; i < 100; i++) {
            const val = toBase26(i);
            expect(seen.has(val)).toBe(false);
            seen.add(val);
        }
    });
});

// Branch number derivation rules (pure logic, no DB)
describe('branch numbering rules', () => {
    // The same pure functions getNextCanonicalBranch / getNextFanfictionBranch use.

    const canonicalChapterNumber = (number: string, base: number, index: number) =>
        canonicalBranchNumber({ chapterNumber: number, baseChapterNumber: base }, index).chapterNumber;
    const fanfictionChapterNumber = (number: string, base: number, index: number) =>
        fanfictionBranchNumber({ chapterNumber: number, baseChapterNumber: base }, index).chapterNumber;

    it('first canonical child of chapter 1 becomes chapter 2', () => {
        expect(canonicalChapterNumber('1', 1, 1)).toBe('2');
    });

    it('second canonical child of chapter 1 becomes chapter 2.1', () => {
        expect(canonicalChapterNumber('1', 1, 2)).toBe('2.1');
    });

    it('third canonical child of chapter 1 becomes chapter 2.2', () => {
        expect(canonicalChapterNumber('1', 1, 3)).toBe('2.2');
    });

    it('first canonical child of a branch chapter (2.1) inherits the suffix', () => {
        expect(canonicalChapterNumber('2.1', 2, 1)).toBe('3.1');
    });

    it('second canonical child of a branch chapter (2.1) appends a decimal', () => {
        expect(canonicalChapterNumber('2.1', 2, 2)).toBe('3.1.1');
    });

    it('first fanfiction child of chapter 1 becomes 2.A', () => {
        expect(fanfictionChapterNumber('1', 1, 1)).toBe('2.A');
    });

    it('second fanfiction child of chapter 1 becomes 2.B', () => {
        expect(fanfictionChapterNumber('1', 1, 2)).toBe('2.B');
    });

    it('27th fanfiction child becomes 2.AA (wraps to double-letter)', () => {
        expect(fanfictionChapterNumber('1', 1, 27)).toBe('2.AA');
    });

    it('first fanfiction child of a branch chapter (3.1) inherits suffix', () => {
        expect(fanfictionChapterNumber('3.1', 3, 1)).toBe('4.1.A');
    });

    it('canonical and fanfiction children never produce the same label for the same parent', () => {
        const canonicals = new Set(
            Array.from({ length: 10 }, (_, i) => canonicalChapterNumber('1', 1, i + 1))
        );
        const fanfictions = new Set(
            Array.from({ length: 10 }, (_, i) => fanfictionChapterNumber('1', 1, i + 1))
        );
        const intersection = [...canonicals].filter(x => fanfictions.has(x));
        expect(intersection).toHaveLength(0);
    });
});
