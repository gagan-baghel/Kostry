/**
 * Authentication endpoints — /api/auth/me, /api/auth/logout, profile update.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `auth-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

test.describe('GET /api/auth/me', () => {
    test('returns 401 without session cookie', async ({ request }) => {
        const res = await request.get('/api/auth/me');
        expect(res.status()).toBe(401);
    });

    test('returns user data with valid session', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'me-reader' });

        const res = await request.get('/api/auth/me', { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.user.username).toBe(user.username);
        expect(body.user.email).toBe(user.email);
        expect(body.user._id).toBe(user.userId);
    });

    test('does not expose email to unauthenticated caller', async ({ request }) => {
        const res = await request.get('/api/auth/me');
        expect(res.status()).toBe(401);
    });
});

test.describe('POST /api/auth/logout', () => {
    test('returns 200 and clears the session cookie', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'logout-user' });

        const res = await request.post('/api/auth/logout', { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.message).toMatch(/logged out/i);

        const setCookie = res.headers()['set-cookie'] || '';
        expect(setCookie).toContain('kostry_session=');
        expect(setCookie).toContain('Max-Age=0');
    });
});

test.describe('POST /api/auth/google — validation', () => {
    test('returns 400 when credential is missing', async ({ request }) => {
        const res = await request.post('/api/auth/google', { data: {} });
        expect(res.status()).toBe(400);
    });

    test('returns 400 when credential is empty string', async ({ request }) => {
        const res = await request.post('/api/auth/google', { data: { credential: '' } });
        expect(res.status()).toBe(400);
    });

    test('returns 4xx/5xx for invalid Google token', async ({ request }) => {
        const res = await request.post('/api/auth/google', { data: { credential: 'not.a.valid.token' } });
        expect(res.status()).toBeGreaterThanOrEqual(400);
    });
});

test.describe('PUT /api/auth/me — profile update', () => {
    test('updates displayName', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-update' });

        const res = await request.put('/api/auth/me', {
            headers: authHeaders(user),
            data: { displayName: 'Updated Name' },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.user.displayName).toBe('Updated Name');
    });

    test('updates bio, location, website', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-fields' });

        const res = await request.put('/api/auth/me', {
            headers: authHeaders(user),
            data: {
                bio: 'A short bio',
                location: 'Somewhere',
                website: 'https://example.com',
            },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.user.bio).toBe('A short bio');
    });

    test('rejects displayName > 50 chars', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-long-name' });

        const res = await request.put('/api/auth/me', {
            headers: authHeaders(user),
            data: { displayName: 'A'.repeat(51) },
        });
        expect(res.status()).toBe(400);
    });

    test('rejects bio > 500 chars', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-long-bio' });

        const res = await request.put('/api/auth/me', {
            headers: authHeaders(user),
            data: { bio: 'B'.repeat(501) },
        });
        expect(res.status()).toBe(400);
    });

    test('rejects username change to already-taken username', async ({ request }) => {
        const userA = await createTestUser(request, { runId: RUN_ID, suffix: 'taken-a' });
        const userB = await createTestUser(request, { runId: RUN_ID, suffix: 'taken-b' });

        const res = await request.put('/api/auth/me', {
            headers: authHeaders(userB),
            data: { username: userA.username },
        });
        expect(res.status()).toBe(400);
        const body = await res.json();
        expect(body.error).toMatch(/taken/i);
    });

    test('rejects update without auth', async ({ request }) => {
        const res = await request.put('/api/auth/me', { data: { displayName: 'Hacker' } });
        expect(res.status()).toBe(401);
    });

    test('rejects username < 3 chars', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'short-uname' });
        const res = await request.put('/api/auth/me', {
            headers: authHeaders(user),
            data: { username: 'ab' },
        });
        expect(res.status()).toBe(400);
    });

    test('rejects invalid dob', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'bad-dob' });
        const res = await request.put('/api/auth/me', {
            headers: authHeaders(user),
            data: { dob: 'not-a-date' },
        });
        expect(res.status()).toBe(400);
    });
});

test.describe('session revocation (tokenVersion)', () => {
    test('logout invalidates the token, not just the cookie', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'revoke' });

        // The token works before logout.
        const before = await request.get('/api/auth/me', { headers: authHeaders(user) });
        expect(before.status()).toBe(200);

        // Log out while explicitly replaying the SAME token. This is the attack
        // being defended against: an attacker holding a captured copy is not
        // affected by the victim's cookie being cleared, so the server must
        // invalidate the token itself.
        const logout = await request.post('/api/auth/logout', { headers: authHeaders(user) });
        expect(logout.status()).toBe(200);

        // Same token, replayed after logout -> must now be rejected.
        const after = await request.get('/api/auth/me', { headers: authHeaders(user) });
        expect(after.status()).toBe(401);
    });

    test('revocation applies to every route behind getAuthUser, not just /me', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'revoke-wide' });
        await request.post('/api/auth/logout', { headers: authHeaders(user) });

        // A mutating route must reject the revoked token too.
        const res = await request.post('/api/likes', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: '507f1f77bcf86cd799439011' },
        });
        expect(res.status()).toBe(401);
    });

    test('logout without a session still succeeds', async ({ request }) => {
        const res = await request.post('/api/auth/logout');
        expect(res.status()).toBe(200);
    });
});
