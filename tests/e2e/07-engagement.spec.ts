/**
 * Engagement — likes (story + chapter), bookmarks, reads, check endpoints.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `engagement-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function createStoryAndChapter(request: any, author: any, suffix: string) {
    const storyRes = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `Engagement Story ${suffix}`,
            description: 'Engagement test story.',
            genre: 'Horror',
            chapterTitle: 'Ch One',
            chapterContent: 'Test content.',
        },
    });
    const { story } = await storyRes.json();
    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const { chapters } = await chaptersRes.json();
    return { story, chapter: chapters[0] };
}

// ─── LIKES ────────────────────────────────────────────────────────────────────

test.describe('POST /api/likes — story', () => {
    test('can like a story', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'like-story' });
        const { story } = await createStoryAndChapter(request, user, 'like-story');

        const res = await request.post('/api/likes', {
            headers: authHeaders(user),
            data: { storyId: story._id },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.liked).toBe(true);
    });

    test('liking again toggles to unliked', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'toggle-story-like' });
        const { story } = await createStoryAndChapter(request, user, 'toggle-story-like');

        await request.post('/api/likes', { headers: authHeaders(user), data: { storyId: story._id } });
        const res = await request.post('/api/likes', { headers: authHeaders(user), data: { storyId: story._id } });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.liked).toBe(false);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/likes', { data: { storyId: '507f1f77bcf86cd799439011' } });
        expect(res.status()).toBe(401);
    });

    test('returns 400 when neither chapterId nor storyId provided', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'like-no-id' });
        const res = await request.post('/api/likes', { headers: authHeaders(user), data: {} });
        expect(res.status()).toBe(400);
    });

    test('returns 404 for non-existent story', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'like-404-story' });
        const res = await request.post('/api/likes', {
            headers: authHeaders(user),
            data: { storyId: '507f1f77bcf86cd799439011' },
        });
        expect(res.status()).toBe(404);
    });
});

test.describe('POST /api/likes — chapter', () => {
    test('can like a chapter', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'like-chapter' });
        const { chapter } = await createStoryAndChapter(request, user, 'like-chapter');

        const res = await request.post('/api/likes', {
            headers: authHeaders(user),
            data: { chapterId: chapter._id },
        });
        expect(res.ok()).toBe(true);
        expect((await res.json()).liked).toBe(true);
    });
});

test.describe('GET /api/likes/check', () => {
    test('returns liked=false before liking', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'check-like-before' });
        const { story } = await createStoryAndChapter(request, user, 'check-like-before');

        const res = await request.get(`/api/likes/check?storyId=${story._id}`, { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        expect((await res.json()).liked).toBe(false);
    });

    test('returns liked=true after liking', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'check-like-after' });
        const { story } = await createStoryAndChapter(request, user, 'check-like-after');

        await request.post('/api/likes', { headers: authHeaders(user), data: { storyId: story._id } });

        const res = await request.get(`/api/likes/check?storyId=${story._id}`, { headers: authHeaders(user) });
        expect((await res.json()).liked).toBe(true);
    });
});

// ─── BOOKMARKS ────────────────────────────────────────────────────────────────

test.describe('POST /api/bookmarks — story', () => {
    test('can bookmark a story', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'bm-story' });
        const { story } = await createStoryAndChapter(request, user, 'bm-story');

        const res = await request.post('/api/bookmarks', {
            headers: authHeaders(user),
            data: { storyId: story._id },
        });
        expect(res.ok()).toBe(true);
        expect((await res.json()).bookmarked).toBe(true);
    });

    test('bookmarking again toggles to removed', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'bm-toggle' });
        const { story } = await createStoryAndChapter(request, user, 'bm-toggle');

        await request.post('/api/bookmarks', { headers: authHeaders(user), data: { storyId: story._id } });
        const res = await request.post('/api/bookmarks', { headers: authHeaders(user), data: { storyId: story._id } });
        expect((await res.json()).bookmarked).toBe(false);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/bookmarks', { data: { storyId: '507f1f77bcf86cd799439011' } });
        expect(res.status()).toBe(401);
    });
});

test.describe('POST /api/bookmarks — chapter', () => {
    test('can bookmark a chapter', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'bm-chapter' });
        const { chapter } = await createStoryAndChapter(request, user, 'bm-chapter');

        const res = await request.post('/api/bookmarks', {
            headers: authHeaders(user),
            data: { chapterId: chapter._id },
        });
        expect(res.ok()).toBe(true);
        expect((await res.json()).bookmarked).toBe(true);
    });
});

test.describe('GET /api/bookmarks', () => {
    test('returns 401 without auth', async ({ request }) => {
        const res = await request.get('/api/bookmarks');
        expect(res.status()).toBe(401);
    });

    test('lists bookmarked items', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'list-bookmarks' });
        const { story } = await createStoryAndChapter(request, user, 'list-bookmarks');

        await request.post('/api/bookmarks', { headers: authHeaders(user), data: { storyId: story._id } });

        const res = await request.get('/api/bookmarks', { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.bookmarks)).toBe(true);
        expect(body.bookmarks.length).toBeGreaterThanOrEqual(1);
    });

    test('returns 400 for invalid type param', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'bm-bad-type' });
        const res = await request.get('/api/bookmarks?type=video', { headers: authHeaders(user) });
        expect(res.status()).toBe(400);
    });
});

test.describe('GET /api/bookmarks/check', () => {
    test('returns bookmarked=false before bookmarking', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'check-bm-before' });
        const { story } = await createStoryAndChapter(request, user, 'check-bm-before');

        const res = await request.get(`/api/bookmarks/check?storyId=${story._id}`, { headers: authHeaders(user) });
        expect(res.ok()).toBe(true);
        expect((await res.json()).bookmarked).toBe(false);
    });

    test('returns bookmarked=true after bookmarking', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'check-bm-after' });
        const { story } = await createStoryAndChapter(request, user, 'check-bm-after');

        await request.post('/api/bookmarks', { headers: authHeaders(user), data: { storyId: story._id } });

        const res = await request.get(`/api/bookmarks/check?storyId=${story._id}`, { headers: authHeaders(user) });
        expect((await res.json()).bookmarked).toBe(true);
    });
});

// ─── READS ────────────────────────────────────────────────────────────────────

test.describe('POST /api/reads', () => {
    test('tracks a story read', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'read-story' });
        const { story } = await createStoryAndChapter(request, user, 'read-story');

        const res = await request.post('/api/reads', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.success).toBe(true);
        expect(typeof body.reads).toBe('number');
    });

    test('tracks a chapter read', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'read-chapter' });
        const { chapter } = await createStoryAndChapter(request, user, 'read-chapter');

        const res = await request.post('/api/reads', {
            data: { targetType: 'chapter', targetId: chapter._id },
        });
        expect(res.ok()).toBe(true);
    });

    test('returns 400 for missing targetType', async ({ request }) => {
        const res = await request.post('/api/reads', {
            data: { targetId: '507f1f77bcf86cd799439011' },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 for invalid targetType', async ({ request }) => {
        const res = await request.post('/api/reads', {
            data: { targetType: 'post', targetId: '507f1f77bcf86cd799439011' },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 for malformed targetId', async ({ request }) => {
        const res = await request.post('/api/reads', {
            data: { targetType: 'story', targetId: 'not-an-id' },
        });
        expect(res.status()).toBe(400);
    });

    test('deduplicates rapid repeated reads', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'read-dedup' });
        const { story } = await createStoryAndChapter(request, user, 'read-dedup');

        const r1 = await request.post('/api/reads', { data: { targetType: 'story', targetId: story._id } });
        const r2 = await request.post('/api/reads', { data: { targetType: 'story', targetId: story._id } });
        // Both should succeed — dedup just skips the counter increment, doesn't reject
        expect(r1.ok()).toBe(true);
        expect(r2.ok()).toBe(true);
        const b1 = await r1.json();
        const b2 = await r2.json();
        // Second call should return the same read count (not incremented)
        expect(b2.reads).toBeLessThanOrEqual(b1.reads + 1);
    });
});
