/**
 * Chapter CRUD — create (canonical / fanfic / merge-request), read,
 * archive, unarchive, promote, delete. Also covers branching numbering.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `chapters-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function createStoryWithFirstChapter(request: any, author: any, suffix: string) {
    const res = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `Chap-Story ${suffix}`,
            description: 'Chapter test story.',
            genre: 'Fantasy',
            chapterTitle: 'Chapter One',
            chapterContent: 'The beginning of everything.',
        },
    });
    expect(res.status()).toBe(201);
    const { story } = await res.json();

    // Fetch the first chapter
    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const chaptersBody = await chaptersRes.json();
    const firstChapter = chaptersBody.chapters[0];
    return { story, firstChapter };
}

test.describe('POST /api/chapters — create continuation', () => {
    test('story author creates a canonical continuation', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'canon-author' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'canon');

        const res = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Chapter Two',
                content: 'The story continues...',
                branchType: 'canonical',
            },
        });
        expect(res.status()).toBe(201);
        const body = await res.json();
        expect(body.chapter.branchType).toBe('canonical');
        expect(body.chapter.chapterNumber).toBe('2');
    });

    test('contributor creates a fanfiction branch', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'fanfic-author' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'fanfic-contrib' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'fanfic');

        const res = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Alt Chapter Two',
                content: 'A different path...',
                branchType: 'fanfiction',
            },
        });
        expect(res.status()).toBe(201);
        const body = await res.json();
        expect(body.chapter.branchType).toBe('fanfiction');
        expect(body.chapter.chapterNumber).toBe('2.A');
    });

    test('contributor creates a merge-request (pending) chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-author' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-contrib' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'mr');

        const res = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Proposed Chapter Two',
                content: 'A contribution for review...',
                submitForMerge: true,
            },
        });
        expect(res.status()).toBe(201);
        const body = await res.json();
        expect(body.chapter.branchType).toBe('pending');
        expect(body.mergeRequest).toBeTruthy();
        expect(body.mergeRequest.status).toBe('pending');
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/chapters', {
            data: { storyId: '507f1f77bcf86cd799439011', parentChapterId: '507f1f77bcf86cd799439011', title: 'X', content: 'Y', branchType: 'fanfiction' },
        });
        expect(res.status()).toBe(401);
    });

    test('returns 400 when title is missing', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'chap-no-title' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'no-title');
        const res = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: '',
                content: 'Content here.',
                branchType: 'canonical',
            },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 when content is missing', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'chap-no-content' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'no-content');
        const res = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Valid Title',
                content: '',
                branchType: 'canonical',
            },
        });
        expect(res.status()).toBe(400);
    });

    test('duplicate title under same parent is rejected', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'dup-title' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'dup-title');

        await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Duplicate Title', content: 'First.', branchType: 'canonical' },
        });
        const res2 = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Duplicate Title', content: 'Second.', branchType: 'canonical' },
        });
        expect(res2.status()).toBe(409);
    });

    test('second canonical child gets .1 suffix', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'two-canon' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'two-canon');

        const r1 = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Canon A', content: 'A.', branchType: 'canonical' },
        });
        const r2 = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Canon B', content: 'B.', branchType: 'canonical' },
        });
        expect(r1.status()).toBe(201);
        expect(r2.status()).toBe(201);
        const b1 = await r1.json();
        const b2 = await r2.json();
        expect(b1.chapter.chapterNumber).toBe('2');
        expect(b2.chapter.chapterNumber).toBe('2.1');
    });
});

test.describe('GET /api/chapters/:id', () => {
    test('fetches chapter by id', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'fetch-chap' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'fetch-chap');
        const res = await request.get(`/api/chapters/${firstChapter._id}?story=${story._id}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.chapter._id).toBeTruthy();
    });

    test('returns 404 for unknown chapter id', async ({ request }) => {
        const res = await request.get('/api/chapters/507f1f77bcf86cd799439011');
        expect(res.status()).toBe(404);
    });
});

test.describe('POST /api/chapters/:id/archive', () => {
    test('story author can archive a non-root canonical chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'archive-author' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'archive');

        const chapRes = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'To Archive', content: 'X', branchType: 'canonical' },
        });
        const { chapter } = await chapRes.json();

        const res = await request.post(`/api/chapters/${chapter._id}/archive`, {
            headers: authHeaders(author),
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.archived).toBe(true);
    });

    test('returns 400 when trying to archive root chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'archive-root' });
        const { firstChapter } = await createStoryWithFirstChapter(request, author, 'archive-root');

        const res = await request.post(`/api/chapters/${firstChapter._id}/archive`, {
            headers: authHeaders(author),
        });
        expect(res.status()).toBe(400);
    });

    test('non-author gets 403', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'arch-owner' });
        const intruder = await createTestUser(request, { runId: RUN_ID, suffix: 'arch-intruder' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'arch-403');

        const chapRes = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Ch2 Forbidden', content: 'X', branchType: 'canonical' },
        });
        const { chapter } = await chapRes.json();

        const res = await request.post(`/api/chapters/${chapter._id}/archive`, {
            headers: authHeaders(intruder),
        });
        expect(res.status()).toBe(403);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/chapters/507f1f77bcf86cd799439011/archive');
        expect(res.status()).toBe(401);
    });
});

test.describe('POST /api/chapters/:id/unarchive', () => {
    test('author can unarchive a chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'unarchive' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'unarchive');

        const chapRes = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Temp Chapter', content: 'Y', branchType: 'canonical' },
        });
        const { chapter } = await chapRes.json();

        await request.post(`/api/chapters/${chapter._id}/archive`, { headers: authHeaders(author) });

        const res = await request.post(`/api/chapters/${chapter._id}/unarchive`, {
            headers: authHeaders(author),
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.unarchived).toBe(true);
    });
});

test.describe('DELETE /api/chapters/:id/delete', () => {
    test('author can delete a leaf fanfiction chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'del-chap' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'del-chap');

        const chapRes = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Delete Me', content: 'Z', branchType: 'fanfiction' },
        });
        const { chapter } = await chapRes.json();

        const res = await request.post(`/api/chapters/${chapter._id}/delete`, {
            headers: authHeaders(author),
        });
        expect(res.ok()).toBe(true);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/chapters/507f1f77bcf86cd799439011/delete');
        expect(res.status()).toBe(401);
    });
});

test.describe('GET /api/chapters/validate-title', () => {
    test('validates unique title under parent', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'validate-title' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'validate-title');

        // The endpoint requires auth and returns { ok: true } when the title is free.
        const freeRes = await request.get(
            `/api/chapters/validate-title?storyId=${story._id}&parentChapterId=${firstChapter._id}&title=Free+Title+XYZ`,
            { headers: authHeaders(author) }
        );
        expect(freeRes.ok()).toBe(true);
        const freeBody = await freeRes.json();
        expect(freeBody.ok).toBe(true);
    });

    test('returns 409 for a title already used under the same parent', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'validate-dup' });
        const { story, firstChapter } = await createStoryWithFirstChapter(request, author, 'validate-dup');

        await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: { storyId: story._id, parentChapterId: firstChapter._id, title: 'Taken Title', content: 'X', branchType: 'canonical' },
        });

        const res = await request.get(
            `/api/chapters/validate-title?storyId=${story._id}&parentChapterId=${firstChapter._id}&title=Taken+Title`,
            { headers: authHeaders(author) }
        );
        expect(res.status()).toBe(409);
    });

    test('requires authentication', async ({ request }) => {
        const res = await request.get('/api/chapters/validate-title?storyId=507f1f77bcf86cd799439011&title=X');
        expect(res.status()).toBe(401);
    });
});
