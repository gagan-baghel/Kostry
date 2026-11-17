import { describe, expect, it } from 'vitest';
import { normalizeReasonCode } from '@/lib/services/ReportService';

describe('normalizeReasonCode', () => {
    it('keeps known reasons and files everything else as other', () => {
        expect(normalizeReasonCode('harassment')).toBe('harassment');
        expect(normalizeReasonCode('made-up')).toBe('other');
    });
    it('never accepts inherited object keys', () => {
        for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
            expect(normalizeReasonCode(key)).toBe('other');
        }
    });
});
