/**
 * Story CRUD — create, read, update, delete, access control.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `stories-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

function storyPayload(suffix: string) {
    return {
        title: `E2E Story ${suffix}`,
        description: 'An automated test story created by Playwright.',
        genre: 'Fantasy',
        chapterTitle: 'Chapter One',
        chapterContent: 'Once upon a time in a land far away...',
        tags: ['e2e', 'test'],
    };
}

test.describe('POST /api/stories', () => {
    test('creates a story and first chapter (201)', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'create-author' });

        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('create'),
        });
        expect(res.status()).toBe(201);
        const body = await res.json();
        expect(body.story.title).toBe('E2E Story create');
        expect(body.story.slug).toBeTruthy();
        expect(body.story.author).toBeTruthy();
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/stories', { data: storyPayload('noauth') });
        expect(res.status()).toBe(401);
    });

    test('returns 400 when title is missing', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'no-title' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { ...storyPayload('no-title'), title: '' },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 when description is missing', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'no-desc' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { ...storyPayload('no-desc'), description: '' },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 when chapterContent is missing', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'no-content' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { ...storyPayload('no-content'), chapterContent: '' },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 when title exceeds 200 chars', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'long-title' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { ...storyPayload('long-title'), title: 'T'.repeat(201) },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 for invalid coverImage URL', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'bad-cover' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { ...storyPayload('bad-cover'), coverImage: 'javascript:alert(1)' },
        });
        expect(res.status()).toBe(400);
    });

    test('accepts valid https coverImage URL', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'good-cover' });
        const res = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: { ...storyPayload('good-cover'), coverImage: 'https://example.com/img.jpg' },
        });
        expect(res.status()).toBe(201);
    });
});

test.describe('GET /api/stories/:id', () => {
    test('fetches story by slug', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'fetch-by-slug' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('fetch-by-slug'),
        });
        const { story } = await createRes.json();

        const res = await request.get(`/api/stories/${story.slug}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.story._id).toBe(story._id.toString());
        expect(body.firstChapter).toBeTruthy();
    });

    test('fetches story by _id', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'fetch-by-id' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('fetch-by-id'),
        });
        const { story } = await createRes.json();

        const res = await request.get(`/api/stories/${story._id}`);
        expect(res.ok()).toBe(true);
    });

    test('returns 404 for unknown slug', async ({ request }) => {
        const res = await request.get('/api/stories/slug-that-does-not-exist-e2e-xyz');
        expect(res.status()).toBe(404);
    });

    test('author can see own draft story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'draft-owner' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('draft-owner'),
        });
        const { story } = await createRes.json();

        // Archive it (status=archived hides from public)
        await request.put(`/api/stories/${story._id}`, {
            headers: authHeaders(author),
            data: { status: 'archived' },
        });

        // Owner can still see it
        const ownerRes = await request.get(`/api/stories/${story._id}`, { headers: authHeaders(author) });
        expect(ownerRes.ok()).toBe(true);

        // Anonymous visitor gets 404
        const anonRes = await request.get(`/api/stories/${story._id}`);
        expect(anonRes.status()).toBe(404);
    });
});

test.describe('PUT /api/stories/:id', () => {
    test('author can update title, description, genre', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'update-author' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('update'),
        });
        const { story } = await createRes.json();

        const res = await request.put(`/api/stories/${story._id}`, {
            headers: authHeaders(author),
            data: { title: 'Updated Title', description: 'New description.', genre: 'Sci-Fi' },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.story.title).toBe('Updated Title');
        expect(body.story.genre).toBe('Sci-Fi');
    });

    test('non-author gets 403', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'update-owner' });
        const intruder = await createTestUser(request, { runId: RUN_ID, suffix: 'update-intruder' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('update-owner'),
        });
        const { story } = await createRes.json();

        const res = await request.put(`/api/stories/${story._id}`, {
            headers: authHeaders(intruder),
            data: { title: 'Hacked' },
        });
        expect(res.status()).toBe(403);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.put('/api/stories/507f1f77bcf86cd799439011', {
            data: { title: 'X' },
        });
        expect(res.status()).toBe(401);
    });
});

test.describe('DELETE /api/stories/:id', () => {
    test('author can delete a single-chapter story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'delete-author' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('delete'),
        });
        const { story } = await createRes.json();

        const delRes = await request.delete(`/api/stories/${story._id}`, {
            headers: authHeaders(author),
        });
        expect(delRes.ok()).toBe(true);

        const fetchRes = await request.get(`/api/stories/${story._id}`);
        expect(fetchRes.status()).toBe(404);
    });

    test('non-author gets 403', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'delete-owner' });
        const intruder = await createTestUser(request, { runId: RUN_ID, suffix: 'delete-intruder' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('delete-owner'),
        });
        const { story } = await createRes.json();

        const res = await request.delete(`/api/stories/${story._id}`, {
            headers: authHeaders(intruder),
        });
        expect(res.status()).toBe(403);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.delete('/api/stories/507f1f77bcf86cd799439011');
        expect(res.status()).toBe(401);
    });
});

test.describe('GET /api/stories/:id/chapters', () => {
    test('returns chapter list for a story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'chapters-list' });
        const createRes = await request.post('/api/stories', {
            headers: authHeaders(author),
            data: storyPayload('chapters-list'),
        });
        const { story } = await createRes.json();

        const res = await request.get(`/api/stories/${story._id}/chapters`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.chapters)).toBe(true);
        expect(body.chapters.length).toBeGreaterThanOrEqual(1);
    });
});
