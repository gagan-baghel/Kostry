import { describe, expect, it } from 'vitest';
import User from '@/lib/models/User';

/**
 * The username charset is the only thing standing between a member-chosen name
 * and a profile href / canonical URL that interpolates it raw. Validate in
 * memory (validateSync) so this needs no database.
 */
function usernameError(username: string) {
    const doc = new User({ username, email: 'a@b.co', displayName: 'A' });
    return doc.validateSync()?.errors?.username;
}

describe('User.username charset', () => {
    it('accepts the names ensureUniqueUsername generates', () => {
        for (const name of ['john', 'john_smith1', 'e2e-abc123-writer', 'User_9']) {
            expect(usernameError(name), name).toBeUndefined();
        }
    });

    it('rejects characters that would break the profile URL', () => {
        for (const name of ['john smith', 'a/../admin', 'who?x=1', 'tag#frag']) {
            expect(usernameError(name), name).toBeDefined();
        }
    });

    it('rejects homoglyph and bidi impersonation of another member', () => {
        for (const name of ['аdmin', 'admin‮', 'ad​min']) {
            expect(usernameError(name), name).toBeDefined();
        }
    });

    it('still enforces the length bounds', () => {
        expect(usernameError('ab')).toBeDefined();
        expect(usernameError('a'.repeat(31))).toBeDefined();
    });
});
