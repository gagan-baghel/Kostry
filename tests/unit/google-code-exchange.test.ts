import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ token: vi.fn(), verify: vi.fn(), constructor: vi.fn() }));
vi.mock('google-auth-library', () => ({
    OAuth2Client: class {
        constructor(...args: unknown[]) {
            mocks.constructor(...args);
        }
        getToken(code: string) {
            return mocks.token(code);
        }
        verifyIdToken(options: unknown) {
            return mocks.verify(options);
        }
    },
}));
import { isGoogleSwipeEnabled, verifyGoogleAuthorizationCode } from '@/lib/auth/google';
beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('GOOGLE_CLIENT_ID', 'test-client');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('GOOGLE_SWIPE_LOGIN', '1');
    mocks.token.mockResolvedValue({ tokens: { id_token: 'identity-token', access_token: 'not-returned' } });
    mocks.verify.mockResolvedValue({
        getPayload: () => ({ sub: 'google-user', email: 'reader@example.com', email_verified: true }),
    });
});
afterEach(() => vi.unstubAllEnvs());
describe('server-only Google code exchange', () => {
    it('requires an explicit opt-in and a secret', () => {
        expect(isGoogleSwipeEnabled()).toBe(true);
        vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
        expect(isGoogleSwipeEnabled()).toBe(false);
        vi.stubEnv('GOOGLE_CLIENT_SECRET', 'test-secret');
        vi.stubEnv('GOOGLE_SWIPE_LOGIN', '0');
        expect(isGoogleSwipeEnabled()).toBe(false);
    });
    it('exchanges server-side and verifies the returned ID token and audience', async () => {
        const result = await verifyGoogleAuthorizationCode('code', 'https://www.kostry.in');
        expect(mocks.constructor).toHaveBeenCalledWith('test-client', 'test-secret', 'https://www.kostry.in');
        expect(mocks.token).toHaveBeenCalledWith('code');
        expect(mocks.verify).toHaveBeenCalledWith({ idToken: 'identity-token', audience: 'test-client' });
        expect(result).toMatchObject({ googleId: 'google-user', emailVerified: true });
        expect(result).not.toHaveProperty('access_token');
    });
    it('rejects disabled exchanges and responses without identity tokens', async () => {
        mocks.token.mockResolvedValue({ tokens: {} });
        await expect(verifyGoogleAuthorizationCode('code', 'https://www.kostry.in')).rejects.toThrow('identity token');
        vi.stubEnv('GOOGLE_SWIPE_LOGIN', '0');
        await expect(verifyGoogleAuthorizationCode('code', 'https://www.kostry.in')).rejects.toThrow('disabled');
    });
});
