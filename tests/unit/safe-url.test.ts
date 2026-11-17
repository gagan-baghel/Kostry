import { describe, expect, it } from 'vitest';
import { safeExternalUrl, safeRedirectPath } from '@/lib/utils/safe-url';

describe('safeRedirectPath', () => {
    it('keeps same-site paths with query and hash', () => {
        expect(safeRedirectPath('/stories/a?tab=1#top')).toBe('/stories/a?tab=1#top');
    });
    it('refuses anything that leaves the site or is malformed', () => {
        for (const value of [
            '//evil.com',
            '/\\evil.com',
            '/\\/evil.com',
            '/\t/evil.com',
            '/ /evil.com',
            'https://evil.com',
            'evil.com',
            '',
            null,
            ['/a'],
        ]) {
            expect(safeRedirectPath(value)).toBe('/');
        }
    });
});

describe('safeExternalUrl', () => {
    it('allows http(s) only', () => {
        expect(safeExternalUrl('https://example.com/me')).toBe('https://example.com/me');
        expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
        expect(safeExternalUrl('data:text/html,<script>')).toBeNull();
        expect(safeExternalUrl('not a url')).toBeNull();
    });
});
