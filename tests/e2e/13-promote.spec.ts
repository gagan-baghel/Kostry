/**
 * Promote a fan-fiction chapter to canon — POST /api/chapters/:id/promote.
 * Only the story author may promote, and only non-archived fan-fiction chapters
 * that have a parent are eligible.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `promote-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function setupFanfiction(request: any, suffix: string) {
    const author = await createTestUser(request, { runId: RUN_ID, suffix: `${suffix}-author` });
    const contributor = await createTestUser(request, { runId: RUN_ID, suffix: `${suffix}-fan` });

    const storyRes = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `Promote Story ${suffix} ${Date.now()}`,
            description: 'Promotion lifecycle test.',
            genre: 'Fantasy',
            chapterTitle: 'Chapter One',
            chapterContent: 'The canonical opening.',
        },
    });
    expect(storyRes.status()).toBe(201);
    const { story } = await storyRes.json();

    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const firstChapter = (await chaptersRes.json()).chapters[0];

    // A non-author self-publishing with branchType=fanfiction creates an
    // independent fan-fiction branch (not a pending merge request).
    const fanRes = await request.post('/api/chapters', {
        headers: authHeaders(contributor),
        data: {
            storyId: story._id,
            parentChapterId: firstChapter._id,
            title: `Fan Branch ${suffix}`,
            content: 'An alternate timeline that diverges here.',
            branchType: 'fanfiction',
        },
    });
    expect(fanRes.status()).toBe(201);
    const fanChapter = (await fanRes.json()).chapter;
    expect(fanChapter.branchType).toBe('fanfiction');

    return { author, contributor, story, firstChapter, fanChapter };
}

test.describe('POST /api/chapters/:id/promote', () => {
    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/chapters/507f1f77bcf86cd799439011/promote');
        expect(res.status()).toBe(401);
    });

    test('returns 404 for a non-existent chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'promote-404' });
        const res = await request.post('/api/chapters/507f1f77bcf86cd799439011/promote', {
            headers: authHeaders(author),
        });
        expect(res.status()).toBe(404);
    });

    test('the story author promotes a fan-fiction chapter to canon', async ({ request }) => {
        const { author, story, fanChapter } = await setupFanfiction(request, 'happy');

        const res = await request.post(`/api/chapters/${fanChapter._id}/promote`, {
            headers: authHeaders(author),
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.success).toBe(true);

        // The chapter is now canonical in the universe graph.
        const universe = await request.get(`/api/stories/${story._id}/universe`, {
            headers: authHeaders(author),
        });
        const universeBody = await universe.json();
        const promoted = universeBody.chapters.find((c: any) => c._id === fanChapter._id);
        expect(promoted).toBeTruthy();
        expect(promoted.branchType).toBe('canonical');
    });

    test('a non-author cannot promote (403)', async ({ request }) => {
        const { fanChapter } = await setupFanfiction(request, 'deny');
        const stranger = await createTestUser(request, { runId: RUN_ID, suffix: 'promote-stranger' });

        const res = await request.post(`/api/chapters/${fanChapter._id}/promote`, {
            headers: authHeaders(stranger),
        });
        expect(res.status()).toBe(403);
    });

    test('a canonical chapter cannot be promoted (400)', async ({ request }) => {
        const { author, firstChapter } = await setupFanfiction(request, 'canon');

        const res = await request.post(`/api/chapters/${firstChapter._id}/promote`, {
            headers: authHeaders(author),
        });
        expect(res.status()).toBe(400);
    });
});
