/**
 * Reports — submit, validation, deduplication, 404 for missing subject.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `reports-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function createStory(request: any, author: any, suffix: string) {
    const res = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `Report Story ${suffix}`,
            description: 'Story used for report tests.',
            genre: 'Drama',
            chapterTitle: 'Chapter One',
            chapterContent: 'Content.',
        },
    });
    const { story } = await res.json();
    return story;
}

test.describe('POST /api/reports', () => {
    test('authenticated user can report a story', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-story' });
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'report-story-a' });
        const story = await createStory(request, author, 'report');

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'story',
                subjectId: story._id,
                reasonCode: 'spam',
                details: 'This story looks spammy.',
            },
        });
        expect(res.status()).toBe(201);
        const body = await res.json();
        expect(body.reportId).toBeTruthy();
    });

    test('can report with reasonCode=other (default fallback)', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-other' });
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'report-other-a' });
        const story = await createStory(request, author, 'report-other');

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'story',
                subjectId: story._id,
                reasonCode: 'other',
            },
        });
        expect(res.status()).toBe(201);
    });

    test('can report a user', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-user-r' });
        const target = await createTestUser(request, { runId: RUN_ID, suffix: 'report-user-t' });

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'user',
                subjectId: target.userId,
                reasonCode: 'harassment',
            },
        });
        expect(res.status()).toBe(201);
    });

    test('can report a comment', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-comment-r' });
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'report-comment-a' });
        const story = await createStory(request, author, 'report-comment');

        const commentRes = await request.post('/api/comments', {
            headers: authHeaders(author),
            data: { targetType: 'story', targetId: story._id, content: 'A comment to report.' },
        });
        const { comment } = await commentRes.json();

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'comment',
                subjectId: comment._id,
                reasonCode: 'hate_speech',
            },
        });
        expect(res.status()).toBe(201);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/reports', {
            data: {
                subjectType: 'story',
                subjectId: '507f1f77bcf86cd799439011',
                reasonCode: 'spam',
            },
        });
        expect(res.status()).toBe(401);
    });

    test('returns 400 for invalid subjectType', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-bad-type' });

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'video',
                subjectId: '507f1f77bcf86cd799439011',
                reasonCode: 'spam',
            },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 for malformed subjectId', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-bad-id' });

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'story',
                subjectId: 'not-a-valid-id',
                reasonCode: 'spam',
            },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 404 when subject does not exist', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-no-exist' });

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'story',
                subjectId: '507f1f77bcf86cd799439011',
                reasonCode: 'spam',
            },
        });
        expect(res.status()).toBe(404);
    });

    test('deduplicates a report within 24 hours', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-dedup-r' });
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'report-dedup-a' });
        const story = await createStory(request, author, 'report-dedup');

        const payload = {
            subjectType: 'story',
            subjectId: story._id,
            reasonCode: 'spam',
        };

        const first = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: payload,
        });
        expect(first.status()).toBe(201);

        const second = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: payload,
        });
        // Second call should be deduplicated (200) rather than creating a new report
        expect(second.status()).toBe(200);
        const body = await second.json();
        expect(body.deduplicated).toBe(true);
    });

    test('unknown reasonCode falls back to "other" silently', async ({ request }) => {
        const reporter = await createTestUser(request, { runId: RUN_ID, suffix: 'report-unk-code' });
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'report-unk-code-a' });
        const story = await createStory(request, author, 'report-unk-code');

        const res = await request.post('/api/reports', {
            headers: authHeaders(reporter),
            data: {
                subjectType: 'story',
                subjectId: story._id,
                reasonCode: 'unknown_reason_code_xyz',
            },
        });
        // Should still succeed — unrecognised codes default to 'other'
        expect(res.status()).toBe(201);
    });
});
