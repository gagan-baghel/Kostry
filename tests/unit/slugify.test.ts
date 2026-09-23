import { describe, expect, it } from 'vitest';
import { slugify } from '@/lib/utils/slugify';

describe('slugify', () => {
    it('makes a readable ASCII slug', () => {
        expect(slugify('  The Last Signal: Part_2!  ')).toBe('the-last-signal-part-2');
    });

    // A Hindi title used to slug to '', leaving URLs like /stories/ and
    // chapter slugs ending in a bare '-'.
    it('falls back when nothing ASCII survives', () => {
        expect(slugify('मेरी कहानी')).toBe('untitled');
        expect(slugify('मेरी कहानी', 'story')).toBe('story');
    });

    it('keeps the ASCII part of a mixed title', () => {
        expect(slugify('Chapter 1 — मेरी')).toBe('chapter-1');
    });
});
