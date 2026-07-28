import { describe, expect, it } from 'vitest';
import { isSessionGenerationCurrent } from '@/lib/auth/session';

/**
 * Revocation is enforced by a single comparison in getAuthUser, so this is the
 * whole security property: bumping User.tokenVersion must invalidate every
 * token minted before the bump.
 */
describe('session generation', () => {
    it('accepts a token minted at the current generation', () => {
        expect(isSessionGenerationCurrent({ v: 3 }, { tokenVersion: 3 })).toBe(true);
    });

    it('rejects a token from a previous generation (the logout case)', () => {
        // User logged out -> tokenVersion 0 -> 1. The captured token still says 0.
        expect(isSessionGenerationCurrent({ v: 0 }, { tokenVersion: 1 })).toBe(false);
    });

    it('treats a legacy token with no `v` as generation 0', () => {
        // Tokens issued before revocation existed must keep working...
        expect(isSessionGenerationCurrent({}, { tokenVersion: 0 })).toBe(true);
        // ...but the first bump must still invalidate them.
        expect(isSessionGenerationCurrent({}, { tokenVersion: 1 })).toBe(false);
    });

    it('treats a user record with no tokenVersion as generation 0', () => {
        // Documents written before the field existed have it undefined.
        expect(isSessionGenerationCurrent({ v: 0 }, {})).toBe(true);
        expect(isSessionGenerationCurrent({ v: 2 }, {})).toBe(false);
    });

    it('fails closed on a missing session or user', () => {
        expect(isSessionGenerationCurrent(null, { tokenVersion: 0 })).toBe(false);
        expect(isSessionGenerationCurrent({ v: 0 }, null)).toBe(false);
    });
});
