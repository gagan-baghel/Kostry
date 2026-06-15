/**
 * Universe (branch graph) — GET /api/stories/:id/universe.
 * Returns the visible chapter graph + per-branch-type stats, honouring the same
 * visibility rules as the rest of the app (pending branches are author-only).
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `universe-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function setupStory(request: any, suffix: string) {
    const author = await createTestUser(request, { runId: RUN_ID, suffix: `${suffix}-author` });
    const storyRes = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `Universe Story ${suffix} ${Date.now()}`,
            description: 'Universe graph test.',
            genre: 'SciFi',
            chapterTitle: 'Chapter One',
            chapterContent: 'The opening chapter.',
        },
    });
    expect(storyRes.status()).toBe(201);
    const { story } = await storyRes.json();
    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const firstChapter = (await chaptersRes.json()).chapters[0];
    return { author, story, firstChapter };
}

test.describe('GET /api/stories/:id/universe', () => {
    test('returns 404 for a non-existent story id', async ({ request }) => {
        const res = await request.get('/api/stories/507f1f77bcf86cd799439011/universe');
        expect(res.status()).toBe(404);
    });

    test('returns 404 for a non-existent slug', async ({ request }) => {
        const res = await request.get('/api/stories/this-slug-does-not-exist-xyz-9999/universe');
        expect(res.status()).toBe(404);
    });

    test('returns chapters, groupedByType and stats for a published story', async ({ request }) => {
        const { story } = await setupStory(request, 'shape');
        const res = await request.get(`/api/stories/${story._id}/universe`);
        expect(res.ok()).toBe(true);
        const body = await res.json();

        expect(Array.isArray(body.chapters)).toBe(true);
        expect(body.chapters.length).toBeGreaterThan(0);
        expect(body.groupedByType).toBeDefined();
        expect(Array.isArray(body.groupedByType.canonical)).toBe(true);
        expect(body.stats).toBeDefined();
        expect(body.stats.total).toBe(body.chapters.length);
        expect(body.stats.canonical).toBeGreaterThan(0);
    });

    test('resolves by slug as well as by id', async ({ request }) => {
        const { story } = await setupStory(request, 'slug');
        const res = await request.get(`/api/stories/${encodeURIComponent(story.slug)}/universe`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.stats.canonical).toBeGreaterThan(0);
    });

    test('pending branches are visible to the author but hidden from anonymous visitors', async ({ request }) => {
        const { author, story, firstChapter } = await setupStory(request, 'pending');
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'pending-contrib' });

        // A submit-for-merge contribution creates a `pending` chapter awaiting review.
        const mr = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Pending Proposal',
                content: 'Awaiting the author\'s review.',
                submitForMerge: true,
            },
        });
        expect(mr.status()).toBe(201);
        const pendingChapterId = (await mr.json()).chapter._id;

        const anon = await request.get(`/api/stories/${story._id}/universe`);
        const anonBody = await anon.json();
        expect(anonBody.chapters.some((c: any) => c._id === pendingChapterId)).toBe(false);
        expect(anonBody.stats.pending).toBe(0);

        const owner = await request.get(`/api/stories/${story._id}/universe`, {
            headers: authHeaders(author),
        });
        const ownerBody = await owner.json();
        expect(ownerBody.chapters.some((c: any) => c._id === pendingChapterId)).toBe(true);
        expect(ownerBody.stats.pending).toBeGreaterThan(0);
    });

    test('sets a public cache-control for anonymous and a private one for authenticated callers', async ({ request }) => {
        const { author, story } = await setupStory(request, 'cache');

        const anon = await request.get(`/api/stories/${story._id}/universe`);
        expect(anon.headers()['cache-control']).toContain('public');

        const authed = await request.get(`/api/stories/${story._id}/universe`, {
            headers: authHeaders(author),
        });
        expect(authed.headers()['cache-control']).toContain('private');
    });
});
