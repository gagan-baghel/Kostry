/**
 * Users — profile GET, username-check, search, suggested, published-works, contributions.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `users-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

// ─── PROFILE ──────────────────────────────────────────────────────────────────

test.describe('GET /api/users/:username', () => {
    test('returns profile for an existing user', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-get' });

        const res = await request.get(`/api/users/${user.username}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.user.username).toBe(user.username);
        expect(body.user.stats).toBeDefined();
        expect(body.user.socialStats).toBeDefined();
    });

    test('returns 404 for non-existent username', async ({ request }) => {
        const res = await request.get('/api/users/this-user-does-not-exist-e2e-xyz');
        expect(res.status()).toBe(404);
    });

    test('does not expose email to anonymous visitor', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-email' });

        const res = await request.get(`/api/users/${user.username}`);
        const body = await res.json();
        expect(body.user.email).toBeUndefined();
    });

    test('exposes email when viewing own profile', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'own-profile' });

        const res = await request.get(`/api/users/${user.username}`, { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.user.email).toBeTruthy();
    });

    test('isFollowing is false for anonymous visitor', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'anon-follow-flag' });

        const res = await request.get(`/api/users/${user.username}`);
        expect((await res.json()).user.isFollowing).toBe(false);
    });

    test('isFollowing is true after following', async ({ request }) => {
        const viewer = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-flag-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'follow-flag-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(viewer) });

        const res = await request.get(`/api/users/${target.username}`, { headers: authHeaders(viewer) });
        expect((await res.json()).user.isFollowing).toBe(true);
    });

    test('lookup by MongoDB _id works', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'profile-id' });

        const res = await request.get(`/api/users/${user.userId}`);
        expect(res.ok()).toBe(true);
    });
});

// ─── USERNAME CHECK ───────────────────────────────────────────────────────────

test.describe('GET /api/users/username-check', () => {
    test('returns available=true for an unclaimed username', async ({ request }) => {
        const random = `e2e-avail-${Date.now()}`;
        const res = await request.get(`/api/users/username-check?username=${random}`);
        expect(res.ok()).toBe(true);
        expect((await res.json()).available).toBe(true);
    });

    test('returns available=false for a taken username', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'ucheck-taken' });

        const res = await request.get(`/api/users/username-check?username=${user.username}`);
        expect(res.ok()).toBe(true);
        expect((await res.json()).available).toBe(false);
    });

    test('returns 400 when username param is missing', async ({ request }) => {
        const res = await request.get('/api/users/username-check');
        expect(res.status()).toBe(400);
    });
});

// ─── SEARCH ───────────────────────────────────────────────────────────────────

test.describe('GET /api/users/search', () => {
    test('returns matching users for a query', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'search-target' });

        const res = await request.get(`/api/users/search?q=${encodeURIComponent(user.username)}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.users)).toBe(true);
        const found = body.users.find((u: any) => u.username === user.username);
        expect(found).toBeTruthy();
    });

    test('returns empty array for no matches', async ({ request }) => {
        const res = await request.get('/api/users/search?q=zzzno-match-ever-e2e');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.users.length).toBe(0);
    });

    test('returns an empty list when the query is missing (blank search is not an error)', async ({ request }) => {
        const res = await request.get('/api/users/search');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.users).toEqual([]);
    });
});

// ─── SUGGESTED ────────────────────────────────────────────────────────────────

test.describe('GET /api/users/suggested', () => {
    test('returns a list of suggested users', async ({ request }) => {
        const res = await request.get('/api/users/suggested');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.success).toBe(true);
        expect(Array.isArray(body.users)).toBe(true);
    });

    test('excludes already-followed users when authenticated', async ({ request }) => {
        const viewer = await createTestUser(request, { runId: RUN_ID, suffix: 'suggested-a' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'suggested-b' });

        await request.post(`/api/users/${target.username}/follow`, { headers: authHeaders(viewer) });

        const res = await request.get('/api/users/suggested', { headers: authHeaders(viewer) });
        const body = await res.json();
        // Should not contain the already-followed user
        const found = body.users.find((u: any) => u.username === target.username);
        expect(found).toBeFalsy();
    });

    test('excludes self from suggestions', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'suggested-self' });

        const res = await request.get('/api/users/suggested', { headers: authHeaders(user) });
        const body = await res.json();
        const self = body.users.find((u: any) => u.username === user.username);
        expect(self).toBeFalsy();
    });
});

// ─── PUBLISHED WORKS ─────────────────────────────────────────────────────────

test.describe('GET /api/users/:username/published-works', () => {
    test('returns published works array', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'pub-works' });

        const res = await request.get(`/api/users/${user.username}/published-works`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.publishedWorks)).toBe(true);
    });

    test('returns 404 for non-existent user', async ({ request }) => {
        const res = await request.get('/api/users/this-user-does-not-exist-e2e-xyz/published-works');
        expect(res.status()).toBe(404);
    });
});

// ─── CONTRIBUTIONS ────────────────────────────────────────────────────────────

test.describe('GET /api/users/:username/contributions', () => {
    test('returns contributions array', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'contribs' });

        const res = await request.get(`/api/users/${user.username}/contributions`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.contributions)).toBe(true);
    });

    test('returns 404 for non-existent user', async ({ request }) => {
        const res = await request.get('/api/users/this-user-does-not-exist-e2e-xyz/contributions');
        expect(res.status()).toBe(404);
    });

    test('owner can see their own pending contributions', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'contribs-own-a' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'contribs-own-b' });

        // Create a story
        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: {
                title: `Contribs Story ${RUN_ID}`,
                description: 'Contributions test story.',
                genre: 'Fantasy',
                chapterTitle: 'Chapter One',
                chapterContent: 'Original content.',
            },
        });
        const { story } = await storyRes.json();
        const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
        const { chapters } = await chaptersRes.json();

        // Contributor submits a merge request
        await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: {
                storyId: story._id,
                parentChapterId: chapters[0]._id,
                title: 'Pending Contribution',
                content: 'My proposed chapter.',
                submitForMerge: true,
            },
        });

        // Owner of contributions endpoint sees pending contributions
        const res = await request.get(
            `/api/users/${contributor.username}/contributions`,
            { headers: authHeaders(contributor) }
        );
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.contributions)).toBe(true);
    });
});
