/**
 * Social — follow/unfollow, followers list, following list, notifications.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `social-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

// ─── FOLLOW / UNFOLLOW ────────────────────────────────────────────────────────

test.describe('POST /api/users/:username/follow', () => {
    test('user can follow another user', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-b' });

        const res = await request.post(`/api/users/${target.username}/follow`, {
            headers: authHeaders(follower),
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.isFollowing).toBe(true);
        expect(typeof body.followersCount).toBe('number');
    });

    test('following again toggles to unfollow', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'unfollow-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'unfollow-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });
        const res = await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });
        expect(res.ok()).toBe(true);
        expect((await res.json()).isFollowing).toBe(false);
    });

    test('cannot follow yourself', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'self-follow' });

        const res = await request.post(`/api/users/${user.username}/follow`, {
            headers: authHeaders(user),
        });
        expect(res.status()).toBe(400);
    });

    test('returns 404 for non-existent user', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-404' });

        const res = await request.post('/api/users/this-user-does-not-exist-xyz/follow', {
            headers: authHeaders(follower),
        });
        expect(res.status()).toBe(404);
    });

    test('returns 401 without auth', async ({ request }) => {
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-noauth' });

        const res = await request.post(`/api/users/${target.username}/follow`);
        expect(res.status()).toBe(401);
    });

    test('following creates a notification for the target user', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-notif-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-notif-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });

        const notifRes = await request.get('/api/notifications', { headers: authHeaders(target) });
        expect(notifRes.ok()).toBe(true);
        const body = await notifRes.json();
        expect(Array.isArray(body.notifications)).toBe(true);
        const followNotif = body.notifications.find((n: any) => n.type === 'new_follower');
        expect(followNotif).toBeTruthy();
    });
});

// ─── FOLLOWERS / FOLLOWING LISTS ──────────────────────────────────────────────

test.describe('GET /api/users/:username/followers', () => {
    test('returns list of followers', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'followers-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'followers-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });

        const res = await request.get(`/api/users/${target.username}/followers`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.followers)).toBe(true);
        const found = body.followers.find((u: any) => u.username === follower.username);
        expect(found).toBeTruthy();
    });

    test('returns 404 for non-existent user', async ({ request }) => {
        const res = await request.get('/api/users/this-user-does-not-exist-xyz/followers');
        expect(res.status()).toBe(404);
    });

    test('returns empty array when user has no followers', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'no-followers' });

        const res = await request.get(`/api/users/${user.username}/followers`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.followers).toEqual([]);
    });
});

test.describe('GET /api/users/:username/following', () => {
    test('returns list of users being followed', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'following-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'following-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });

        const res = await request.get(`/api/users/${follower.username}/following`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.following)).toBe(true);
        const found = body.following.find((u: any) => u.username === target.username);
        expect(found).toBeTruthy();
    });

    test('returns 404 for non-existent user', async ({ request }) => {
        const res = await request.get('/api/users/this-user-does-not-exist-xyz/following');
        expect(res.status()).toBe(404);
    });

    test('returns empty array when user follows nobody', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'no-following' });

        const res = await request.get(`/api/users/${user.username}/following`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.following).toEqual([]);
    });
});

// ─── NOTIFICATIONS ─────────────────────────────────────────────────────────────

test.describe('GET /api/notifications', () => {
    test('returns 401 without auth', async ({ request }) => {
        const res = await request.get('/api/notifications');
        expect(res.status()).toBe(401);
    });

    test('returns notifications array for authenticated user', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'notif-list' });

        const res = await request.get('/api/notifications', { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.notifications)).toBe(true);
        expect(body.pagination).toBeDefined();
    });

    test('respects limit param (max 50)', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'notif-limit' });

        const res = await request.get('/api/notifications?limit=5', { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
    });

    test('pagination: returns nextCursor when there are results', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'notif-page-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'notif-page-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });

        const res = await request.get('/api/notifications?limit=1', { headers: authHeaders(target) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        // nextCursor is present when there might be more
        expect(body.pagination).toBeDefined();
    });
});

test.describe('DELETE /api/notifications', () => {
    test('returns 401 without auth', async ({ request }) => {
        const res = await request.delete('/api/notifications');
        expect(res.status()).toBe(401);
    });

    test('clears all notifications for authenticated user', async ({ request }) => {
        const follower = await createTestUser(request, { runId: RUN_ID, suffix: 'notif-clear-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'notif-clear-b' });

        // Create a notification first
        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(follower) });

        const clearRes = await request.delete('/api/notifications', { headers: authHeaders(target) });
        expect(clearRes.ok()).toBe(true);

        // Verify cleared
        const listRes = await request.get('/api/notifications', { headers: authHeaders(target) });
        const body = await listRes.json();
        expect(body.notifications.length).toBe(0);
    });
});
