/**
 * Comments — create, list, thread replies, voting.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders } from './helpers/auth';

const RUN_ID = `comments-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function createPublishedStory(request: any, author: any, suffix: string) {
    const res = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `Comment Story ${suffix}`,
            description: 'Story for comment tests.',
            genre: 'Drama',
            chapterTitle: 'Chapter One',
            chapterContent: 'Content for comment testing.',
        },
    });
    const { story } = await res.json();
    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const { chapters } = await chaptersRes.json();
    return { story, chapter: chapters[0] };
}

test.describe('GET /api/comments', () => {
    test('returns comments for a story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'get-story-comments' });
        const { story } = await createPublishedStory(request, author, 'get-story');

        const res = await request.get(`/api/comments?targetType=story&targetId=${story._id}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.comments)).toBe(true);
    });

    test('returns comments for a chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'get-chap-comments' });
        const { chapter } = await createPublishedStory(request, author, 'get-chap');

        const res = await request.get(`/api/comments?targetType=chapter&targetId=${chapter._id}`);
        expect(res.ok()).toBe(true);
    });

    test('returns 400 when targetType is missing', async ({ request }) => {
        const res = await request.get('/api/comments?targetId=507f1f77bcf86cd799439011');
        expect(res.status()).toBe(400);
    });

    test('returns 400 for invalid targetType', async ({ request }) => {
        const res = await request.get('/api/comments?targetType=invalid&targetId=507f1f77bcf86cd799439011');
        expect(res.status()).toBe(400);
    });

    test('returns 400 for malformed targetId', async ({ request }) => {
        const res = await request.get('/api/comments?targetType=story&targetId=not-an-objectid');
        expect(res.status()).toBe(400);
    });

    test('returns 404 for non-existent story', async ({ request }) => {
        const res = await request.get('/api/comments?targetType=story&targetId=507f1f77bcf86cd799439011');
        expect(res.status()).toBe(404);
    });
});

test.describe('POST /api/comments', () => {
    test('authenticated user can post a comment on a story', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'post-comment' });
        const { story } = await createPublishedStory(request, author, 'post-comment');

        const res = await request.post('/api/comments', {
            headers: authHeaders(author),
            data: { targetType: 'story', targetId: story._id, content: 'Great story!' },
        });
        expect(res.status()).toBe(201);
        const body = await res.json();
        expect(body.comment.content).toBe('Great story!');
        expect(body.comment.author.username).toBe(author.username);
    });

    test('can post a comment on a chapter', async ({ request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'post-chap-comment' });
        const { chapter } = await createPublishedStory(request, author, 'post-chap-comment');

        const res = await request.post('/api/comments', {
            headers: authHeaders(author),
            data: { targetType: 'chapter', targetId: chapter._id, content: 'Nice chapter!' },
        });
        expect(res.status()).toBe(201);
    });

    test('can reply to an existing comment', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'reply' });
        const { story } = await createPublishedStory(request, user, 'reply');

        const parentRes = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: 'Parent comment.' },
        });
        const { comment: parentComment } = await parentRes.json();

        const replyRes = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: {
                targetType: 'story',
                targetId: story._id,
                content: 'This is a reply.',
                parentComment: parentComment._id,
            },
        });
        expect(replyRes.status()).toBe(201);
        const replyBody = await replyRes.json();
        expect(replyBody.comment.parentComment).toBeTruthy();
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/comments', {
            data: { targetType: 'story', targetId: '507f1f77bcf86cd799439011', content: 'Hello' },
        });
        expect(res.status()).toBe(401);
    });

    test('returns 400 when content is empty', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'empty-comment' });
        const { story } = await createPublishedStory(request, user, 'empty-comment');

        const res = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: '' },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 when content exceeds 2000 chars', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'long-comment' });
        const { story } = await createPublishedStory(request, user, 'long-comment');

        const res = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: 'X'.repeat(2001) },
        });
        expect(res.status()).toBe(400);
    });

    test('returns 400 for invalid targetType', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'bad-type-comment' });
        const res = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'video', targetId: '507f1f77bcf86cd799439011', content: 'Hello' },
        });
        expect(res.status()).toBe(400);
    });
});

test.describe('POST /api/comments/vote', () => {
    test('user can upvote a comment', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'upvote' });
        const { story } = await createPublishedStory(request, user, 'upvote');

        const commentRes = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: 'Vote on me.' },
        });
        const { comment } = await commentRes.json();

        const voteRes = await request.post('/api/comments/vote', {
            headers: authHeaders(user),
            data: { commentId: comment._id, value: 1 },
        });
        expect(voteRes.ok()).toBe(true);
        const voteBody = await voteRes.json();
        expect(voteBody.userVote).toBe(1);
    });

    test('user can downvote a comment', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'downvote' });
        const { story } = await createPublishedStory(request, user, 'downvote');

        const commentRes = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: 'Downvote me.' },
        });
        const { comment } = await commentRes.json();

        const voteRes = await request.post('/api/comments/vote', {
            headers: authHeaders(user),
            data: { commentId: comment._id, value: -1 },
        });
        expect(voteRes.ok()).toBe(true);
    });

    test('voting again with same value removes the vote (toggle)', async ({ request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'toggle-vote' });
        const { story } = await createPublishedStory(request, user, 'toggle-vote');

        const commentRes = await request.post('/api/comments', {
            headers: authHeaders(user),
            data: { targetType: 'story', targetId: story._id, content: 'Toggle vote.' },
        });
        const { comment } = await commentRes.json();

        await request.post('/api/comments/vote', {
            headers: authHeaders(user),
            data: { commentId: comment._id, value: 1 },
        });
        const res2 = await request.post('/api/comments/vote', {
            headers: authHeaders(user),
            data: { commentId: comment._id, value: 1 },
        });
        expect(res2.ok()).toBe(true);
        const body = await res2.json();
        expect(body.userVote).toBe(0);
    });

    test('returns 401 without auth', async ({ request }) => {
        const res = await request.post('/api/comments/vote', {
            data: { commentId: '507f1f77bcf86cd799439011', value: 1 },
        });
        expect(res.status()).toBe(401);
    });
});
