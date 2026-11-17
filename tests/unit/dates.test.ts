import { describe, expect, it } from 'vitest';
import { formatDate } from '@/lib/utils/dates';

describe('formatDate', () => {
    const lateUtc = '2026-09-23T20:00:00Z';
    it('depends only on the time zone it is given, never the machine', () => {
        expect(formatDate(lateUtc, 'medium', 'UTC')).toBe('Sep 23, 2026');
        expect(formatDate(lateUtc, 'medium', 'Asia/Kolkata')).toBe('Sep 24, 2026');
        expect(formatDate(lateUtc, 'monthYear', 'UTC')).toBe('September 2026');
        expect(formatDate(lateUtc, 'long', 'UTC')).toBe('September 23, 2026');
    });
    it('returns empty text for missing or invalid dates', () => {
        expect(formatDate(null, 'medium', 'UTC')).toBe('');
        expect(formatDate('not a date', 'medium', 'UTC')).toBe('');
    });
});
