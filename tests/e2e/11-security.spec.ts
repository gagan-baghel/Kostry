/**
 * Security — auth guards (401), ownership guards (403), input validation edges,
 * rate limiting headers, and cross-user data isolation.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `security-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

// ─── AUTH GUARDS (401 on every protected mutation) ────────────────────────────

test.describe('Auth guards — 401 without session cookie', () => {
    const placeholderId = '507f1f77bcf86cd799439011';

    test('POST /api/stories requires auth', async ({ request }) => {
        const res = await request.post('/api/stories', {
            data: { title: 'X', description: 'Y', genre: 'Horror', chapterTitle: 'C', chapterContent: 'D' },
        });
        expect(res.status()).toBe(401);
    });

    test('PUT /api/stories/:id requires auth', async ({ request }) => {
        const res = await request.put(`/api/stories/${placeholderId}`, { data: { title: 'X' } });
        expect(res.status()).toBe(401);
    });

    test('DELETE /api/stories/:id requires auth', async ({ request }) => {
        const res = await request.delete(`/api/stories/${placeholderId}`);
        expect(res.status()).toBe(401);
    });

    test('POST /api/chapters requires auth', async ({ request }) => {
        const res = await request.post('/api/chapters', {
            data: { storyId: placeholderId, parentChapterId: placeholderId, title: 'T', content: 'C', branchType: 'fanfiction' },
        });
        expect(res.status()).toBe(401);
    });

    test('POST /api/chapters/:id/archive requires auth', async ({ request }) => {
        const res = await request.post(`/api/chapters/${placeholderId}/archive`);
        expect(res.status()).toBe(401);
    });

    test('POST /api/chapters/:id/unarchive requires auth', async ({ request }) => {
        const res = await request.post(`/api/chapters/${placeholderId}/unarchive`);
        expect(res.status()).toBe(401);
    });

    test('POST /api/chapters/:id/delete requires auth', async ({ request }) => {
        const res = await request.post(`/api/chapters/${placeholderId}/delete`);
        expect(res.status()).toBe(401);
    });

    test('POST /api/merge-requests/:id/accept requires auth', async ({ request }) => {
        const res = await request.post(`/api/merge-requests/${placeholderId}/accept`);
        expect(res.status()).toBe(401);
    });

    test('POST /api/merge-requests/:id/reject requires auth', async ({ request }) => {
        const res = await request.post(`/api/merge-requests/${placeholderId}/reject`);
        expect(res.status()).toBe(401);
    });

    test('GET /api/merge-requests requires auth', async ({ request }) => {
        const res = await request.get('/api/merge-requests');
        expect(res.status()).toBe(401);
    });

    test('POST /api/comments requires auth', async ({ request }) => {
        const res = await request.post('/api/comments', {
            data: { targetType: 'story', targetId: placeholderId, content: 'Hello' },
        });
        expect(res.status()).toBe(401);
    });

    test('POST /api/comments/vote requires auth', async ({ request }) => {
        const res = await request.post('/api/comments/vote', {
            data: { commentId: placeholderId, value: 1 },
        });
        expect(res.status()).toBe(401);
    });

    test('POST /api/likes requires auth', async ({ request }) => {
        const res = await request.post('/api/likes', { data: { storyId: placeholderId } });
        expect(res.status()).toBe(401);
    });

    test('POST /api/bookmarks requires auth', async ({ request }) => {
        const res = await request.post('/api/bookmarks', { data: { storyId: placeholderId } });
        expect(res.status()).toBe(401);
    });

    test('GET /api/bookmarks requires auth', async ({ request }) => {
        const res = await request.get('/api/bookmarks');
        expect(res.status()).toBe(401);
    });

    test('POST /api/users/:username/follow requires auth', async ({ request }) => {
        const res = await request.post('/api/users/someone/follow');
        expect(res.status()).toBe(401);
    });

    test('GET /api/notifications requires auth', async ({ request }) => {
        const res = await request.get('/api/notifications');
        expect(res.status()).toBe(401);
    });

    test('DELETE /api/notifications requires auth', async ({ request }) => {
        const res = await request.delete('/api/notifications');
        expect(res.status()).toBe(401);
    });

    test('GET /api/auth/me requires auth', async ({ request }) => {
        const res = await request.get('/api/auth/me');
        expect(res.status()).toBe(401);
    });

    test('POST /api/reports requires auth', async ({ request }) => {
        const res = await request.post('/api/reports', {
            data: { subjectType: 'story', subjectId: placeholderId, reasonCode: 'spam' },
        });
        expect(res.status()).toBe(401);
    });
});

// ─── OWNERSHIP GUARDS (403 when acting on another user's content) ─────────────

test.describe('Ownership guards — 403 for non-owners', () => {
    test('non-author cannot update a story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'own-story-a' });
        const intruder = await createTestUser(request, { runId: RUN_ID, suffix: 'own-story-b' });

        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'Guard Story', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await createRes.json();

        const res = await request.put(`/api/stories/${story._id}`, {
            headers: authHeaders(intruder),
            data: { title: 'Hacked' },
        });
        expect(res.status()).toBe(403);
    });

    test('non-author cannot delete a story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'del-guard-a' });
        const intruder = await createTestUser(request, { runId: RUN_ID, suffix: 'del-guard-b' });

        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'Delete Guard', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await createRes.json();

        const res = await request.delete(`/api/stories/${story._id}`, { headers: authHeaders(intruder) });
        expect(res.status()).toBe(403);
    });

    test('non-author cannot archive a chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'arch-guard-a' });
        const intruder = await createTestUser(request, { runId: RUN_ID, suffix: 'arch-guard-b' });

        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'Archive Guard', description: 'D', genre: 'Horror', chapterTitle: 'C1', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();
        const chapRes = await request.get(`/api/stories/${story._id}/chapters`);
        const { chapters } = await chapRes.json();

        const ch2Res = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: chapters[0]._id, title: 'C2', content: 'Y', branchType: 'canonical' },
        });
        const { chapter } = await ch2Res.json();

        const res = await request.post(`/api/chapters/${chapter._id}/archive`, { headers: authHeaders(intruder) });
        expect(res.status()).toBe(403);
    });

    test('contributor cannot accept their own merge request', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-acc-guard-a' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-acc-guard-b' });

        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'MR Accept Guard', description: 'D', genre: 'Fantasy', chapterTitle: 'C1', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();
        const chapRes = await request.get(`/api/stories/${story._id}/chapters`);
        const { chapters } = await chapRes.json();

        const mrRes = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: { storyId: story._id, parentChapterId: chapters[0]._id, title: 'MR Chapter', content: 'C', submitForMerge: true },
        });
        const { mergeRequest } = await mrRes.json();

        const res = await request.post(`/api/merge-requests/${mergeRequest._id}/accept`, {
            headers: authHeaders(contributor),
        });
        expect(res.status()).toBe(403);
    });

    test('contributor cannot reject their own merge request', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-rej-guard-a' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-rej-guard-b' });

        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'MR Reject Guard', description: 'D', genre: 'Fantasy', chapterTitle: 'C1', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();
        const chapRes = await request.get(`/api/stories/${story._id}/chapters`);
        const { chapters } = await chapRes.json();

        const mrRes = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: { storyId: story._id, parentChapterId: chapters[0]._id, title: 'MR Chapter 2', content: 'C', submitForMerge: true },
        });
        const { mergeRequest } = await mrRes.json();

        const res = await request.post(`/api/merge-requests/${mergeRequest._id}/reject`, {
            headers: authHeaders(contributor),
        });
        expect(res.status()).toBe(403);
    });

    test('user cannot view another user merge requests via submitter filter', async ({ request }) => {
        const owner = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-spy-guard-a' });
        const spy = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-spy-guard-b' });

        const res = await request.get(`/api/merge-requests?submitter=${owner.userId}`, {
            headers: authHeaders(spy),
        });
        expect(res.status()).toBe(403);
    });
});

// ─── INPUT VALIDATION EDGE CASES ─────────────────────────────────────────────

test.describe('Input validation edge cases', () => {
    test('story title > 200 chars returns 400', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'val-long-title' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(user),
            data: { title: 'T'.repeat(201), description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        expect(res.status()).toBe(400);
    });

    test('story with javascript: coverImage URL returns 400', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'val-xss-cover' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(user),
            data: { title: 'T', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X', coverImage: 'javascript:alert(1)' },
        });
        expect(res.status()).toBe(400);
    });

    test('comment content > 2000 chars returns 400', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'val-long-comment' });
        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(user),
            data: { title: 'Val Story', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();

        const res = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: 'X'.repeat(2001) },
        });
        expect(res.status()).toBe(400);
    });

    test('comment with empty content returns 400', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'val-empty-comment' });
        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(user),
            data: { title: 'Val Story 2', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();

        const res = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: '' },
        });
        expect(res.status()).toBe(400);
    });

    test('reads with invalid targetType returns 400', async ({ request }) => {
        const res = await request.post('/api/reads', {
            data: { targetType: 'blog', targetId: '507f1f77bcf86cd799439011' },
        });
        expect(res.status()).toBe(400);
    });

    test('reads with malformed targetId returns 400', async ({ request }) => {
        const res = await request.post('/api/reads', {
            data: { targetType: 'story', targetId: 'not-valid' },
        });
        expect(res.status()).toBe(400);
    });

    test('bookmarks with invalid type param returns 400', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'val-bm-type' });
        const res = await request.get('/api/bookmarks?type=video', { headers: authHeaders(user) });
        expect(res.status()).toBe(400);
    });

    test('likes with no id provided returns 400', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'val-like-noid' });
        const res = await request.post('/api/likes', { headers: authHeaders(user), data: {} });
        expect(res.status()).toBe(400);
    });

    test('chapter duplicate title under same parent returns 409', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'val-dup-chap' });
        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'Dup Chapter Story', description: 'D', genre: 'Horror', chapterTitle: 'C1', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();
        const chapRes = await request.get(`/api/stories/${story._id}/chapters`);
        const { chapters } = await chapRes.json();

        await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: chapters[0]._id, title: 'Same Title', content: 'A', branchType: 'canonical' },
        });
        const res2 = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: chapters[0]._id, title: 'Same Title', content: 'B', branchType: 'canonical' },
        });
        expect(res2.status()).toBe(409);
    });
});

// ─── DATA ISOLATION ───────────────────────────────────────────────────────────

test.describe('Cross-user data isolation', () => {
    test('anonymous visitor cannot see archived story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'iso-archive' });
        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'Hidden Story', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();

        await request.put(`/api/stories/${story._id}`, {
            headers: authHeaders(author),
            data: { status: 'archived' },
        });

        const res = await request.get(`/api/stories/${story._id}`);
        expect(res.status()).toBe(404);
    });

    test('author can still see their own archived story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'iso-owner' });
        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { title: 'Owner Sees Archived', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();

        await request.put(`/api/stories/${story._id}`, {
            headers: authHeaders(author),
            data: { status: 'archived' },
        });

        const res = await request.get(`/api/stories/${story._id}`, { headers: authHeaders(author) });
        expect(res.ok()).toBe(true);
    });

    test('bookmarks list only returns current user bookmarks', async ({ request }) => {
        const u1 = await createTestUser(request, { runId: RUN_ID, suffix: 'iso-bm-1' });
        const u2 = await createTestUser(request, { runId: RUN_ID, suffix: 'iso-bm-2' });

        const storyRes = await request.post('/api/stories', {
            headers: authHeaders(u1),
            data: { title: 'Iso BM Story', description: 'D', genre: 'Horror', chapterTitle: 'C', chapterContent: 'X' },
        });
        const { story } = await storyRes.json();

        // u1 bookmarks the story
        await request.post('/api/bookmarks', { headers: authHeaders(u1), data: { storyId: story._id } });

        // u2 should not see u1's bookmarks
        const res = await request.get('/api/bookmarks', { headers: authHeaders(u2) });
        const body = await res.json();
        const found = body.bookmarks?.find((b: any) => b.story?._id === story._id || b._id === story._id);
        expect(found).toBeFalsy();
    });

    test('test setup endpoint blocked in production guard (non-secret request returns 404)', async ({ request }) => {
        // Without the correct E2E_TEST_SECRET header, the test endpoint must refuse
        const res = await request.post('/api/test/setup', {
            data: { action: 'create-user', runId: 'malicious', suffix: 'attacker' },
        });
        // Should be 401 (missing secret) or 404 (not found in prod) — never 200/201
        expect(res.status()).toBeGreaterThanOrEqual(400);
    });
});

// ─── RATE LIMIT HEADERS ───────────────────────────────────────────────────────

test.describe('Rate limit response headers', () => {
    test('successful requests do not include Retry-After header', async ({ request }) => {
        const res = await request.get('/api/stories');
        // Normal requests should not have Retry-After set
        expect(res.headers()['retry-after']).toBeUndefined();
    });

    test('responses include cache-control for public endpoints', async ({ request }) => {
        const res = await request.get('/api/stories');
        const cc = res.headers()['cache-control'];
        expect(cc).toBeTruthy();
    });

    test('notification endpoint sets private cache-control', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'cc-notif' });

        const res = await request.get('/api/notifications', { headers: authHeaders(user) });
        const cc = res.headers()['cache-control'];
        expect(cc).toContain('private');
    });
});

// ─── STORED XSS — JSON-LD ESCAPING ────────────────────────────────────────────

test.describe('Stored XSS regression — JSON-LD script breakout', () => {
    test('story title with </script> payload is escaped in the rendered page', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'xss-jsonld' });

        const payload = '</script><img src=x onerror=alert(1)>';
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: {
                title: `XSS ${payload}`,
                description: 'Stored XSS regression probe.',
                genre: 'Horror',
                chapterTitle: 'C1',
                chapterContent: 'Body.',
            },
        });
        expect(createRes.status()).toBe(201);
        const { story } = await createRes.json();

        // Fetch the server-rendered story page HTML.
        const pageRes = await request.get(`/stories/${story.slug}`);
        expect(pageRes.ok()).toBe(true);
        const html = await pageRes.text();

        // The raw script-breakout sequence must never reach the document: the
        // JSON-LD serializer unicode-escapes angle brackets (< / >),
        // and React escapes the same title when rendered in the page body.
        expect(html).not.toContain(payload);
        expect(html).not.toContain('<img src=x onerror=alert(1)>');
        expect(html).toContain('\\u003c');
    });
});
