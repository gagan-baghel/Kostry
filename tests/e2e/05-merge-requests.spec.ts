/**
 * Merge request lifecycle — list, accept, reject.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `mr-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function setupMergeRequest(request: any, runId: string, suffix: string) {
    const author = await createTestUser(request, { runId, suffix: `${suffix}-owner` });
    const contributor = await createTestUser(request, { runId, suffix: `${suffix}-contrib` });

    const storyRes = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `MR Story ${suffix}`,
            description: 'Merge request test story.',
            genre: 'Fantasy',
            chapterTitle: 'Chapter One',
            chapterContent: 'The original chapter.',
        },
    });
    const { story } = await storyRes.json();

    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const chaptersBody = await chaptersRes.json();
    const firstChapter = chaptersBody.chapters[0];

    const mrChapRes = await request.post('/api/chapters', {
        headers: authHeaders(contributor),
        data: {
            storyId: story._id,
            parentChapterId: firstChapter._id,
            title: 'Proposed Chapter Two',
            content: 'A contribution.',
            submissionType: 'merge',
        },
    });
    const mrChapBody = await mrChapRes.json();

    return { author, contributor, story, firstChapter, mergeRequest: mrChapBody.mergeRequest, chapter: mrChapBody.chapter };
}

test.describe('GET /api/merge-requests', () => {
    test('returns 401 without auth', async ({ request }) => {
        const res = await request.get('/api/merge-requests');
        expect(res.status()).toBe(401);
    });

    test('story author sees incoming merge requests', async ({ request }) => {
        const { author, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'list-owner');

        const res = await request.get('/api/merge-requests', { headers: authHeaders(author) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.mergeRequests)).toBe(true);
        const found = body.mergeRequests.find((mr: any) => mr._id === mergeRequest._id);
        expect(found).toBeTruthy();
    });

    test('contributor sees their own outgoing merge request', async ({ request }) => {
        const { contributor, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'list-contrib');

        const res = await request.get(
            `/api/merge-requests?submitter=${contributor.userId}`,
            { headers: authHeaders(contributor) }
        );
        expect(res.ok()).toBe(true);
        const body = await res.json();
        const found = body.mergeRequests.find((mr: any) => mr._id === mergeRequest._id);
        expect(found).toBeTruthy();
    });

    test('contributor cannot view other user merge requests', async ({ request }) => {
        const { contributor } = await setupMergeRequest(request, RUN_ID, 'mr-spy');
        const spy = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-spy-other' });

        const res = await request.get(
            `/api/merge-requests?submitter=${contributor.userId}`,
            { headers: authHeaders(spy) }
        );
        expect(res.status()).toBe(403);
    });

    test('returns counts when includeCounts=1', async ({ request }) => {
        const { author } = await setupMergeRequest(request, RUN_ID, 'mr-counts');

        const res = await request.get('/api/merge-requests?includeCounts=1', { headers: authHeaders(author) });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.counts).toBeDefined();
    });
});

test.describe('POST /api/merge-requests/:id/accept', () => {
    test('story author accepts a merge request', async ({ request }) => {
        const { author, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'accept');

        const res = await request.post(`/api/merge-requests/${mergeRequest._id}/accept`, {
            headers: authHeaders(author),
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.chapter.branchType).toBe('canonical');
        expect(body.chapter.chapterNumber).toBe('2');
    });

    test('contributor cannot accept their own merge request', async ({ request }) => {
        const { contributor, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'accept-self');

        const res = await request.post(`/api/merge-requests/${mergeRequest._id}/accept`, {
            headers: authHeaders(contributor),
        });
        expect(res.status()).toBe(403);
    });

    test('cannot accept an already-processed merge request', async ({ request }) => {
        const { author, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'double-accept');

        await request.post(`/api/merge-requests/${mergeRequest._id}/accept`, {
            headers: authHeaders(author),
        });
        const res2 = await request.post(`/api/merge-requests/${mergeRequest._id}/accept`, {
            headers: authHeaders(author),
        });
        expect(res2.status()).toBeGreaterThanOrEqual(400);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/merge-requests/507f1f77bcf86cd799439011/accept');
        expect(res.status()).toBe(401);
    });
});

test.describe('POST /api/merge-requests/:id/reject', () => {
    test('story author rejects a merge request', async ({ request }) => {
        const { author, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'reject');

        const res = await request.post(`/api/merge-requests/${mergeRequest._id}/reject`, {
            headers: authHeaders(author),
            data: { reviewNotes: 'Not fitting the story arc.' },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.mergeRequest.status).toBe('rejected');
    });

    test('contributor cannot reject their own merge request', async ({ request }) => {
        const { contributor, mergeRequest } = await setupMergeRequest(request, RUN_ID, 'reject-self');

        const res = await request.post(`/api/merge-requests/${mergeRequest._id}/reject`, {
            headers: authHeaders(contributor),
        });
        expect(res.status()).toBe(403);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/merge-requests/507f1f77bcf86cd799439011/reject');
        expect(res.status()).toBe(401);
    });
});
