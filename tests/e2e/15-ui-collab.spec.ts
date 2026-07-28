/**
 * Browser-level E2E for the core collaborative flows that previously had only
 * API coverage: reviewing a merge request from the dashboard, and posting a
 * comment on a chapter. These drive the real React UI end-to-end.
 */
import { test, expect } from '@playwright/test';
import { createTestUser, cleanupTestRun, authHeaders, sessionCookie } from './helpers/auth';

const RUN_ID = `ui-collab-${Date.now()}`;
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3100';

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

async function seedStory(request: any, author: any, suffix: string) {
    const storyRes = await request.post('/api/stories', {
        headers: authHeaders(author),
        data: {
            title: `${suffix} ${Date.now()}`,
            description: 'Collaborative flow fixture.',
            genre: 'Fantasy',
            chapterTitle: 'Chapter One',
            chapterContent: 'The original opening that others may build upon.',
        },
    });
    expect(storyRes.status()).toBe(201);
    const { story } = await storyRes.json();
    const chaptersRes = await request.get(`/api/stories/${story._id}/chapters`);
    const firstChapter = (await chaptersRes.json()).chapters[0];
    return { story, firstChapter };
}

test.describe('Merge-request review works in the browser', () => {
    test('a story author accepts a contribution from the dashboard', async ({ page, context, request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-author' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-contrib' });
        const { story, firstChapter } = await seedStory(request, author, 'MR UI Story');

        const mrRes = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Proposed Episode Two',
                content: 'A worthy continuation of the tale that the author can merge.',
                submitForMerge: true,
            },
        });
        expect(mrRes.status()).toBe(201);

        await context.addCookies([sessionCookie(author, BASE)]);
        await page.goto('/dashboard/merge-requests');

        // The pending pitch for this story is listed with its review controls.
        await expect(page.getByRole('link', { name: story.title }).first()).toBeVisible();
        const accept = page.getByRole('button', { name: /accept & merge/i }).first();
        await expect(accept).toBeVisible();
        // The dashboard drops the card from "pending" optimistically, so wait for
        // the accept to actually persist before switching tabs — otherwise the
        // accepted-tab fetch can race ahead of the server write.
        await Promise.all([
            page.waitForResponse((r) => /\/api\/merge-requests\/.*\/accept/.test(r.url()) && r.request().method() === 'POST'),
            accept.click(),
        ]);

        // After merging, the request leaves "pending" and surfaces under "accepted".
        await page.getByRole('tab', { name: /accepted/i }).click();
        await expect(page.getByRole('link', { name: story.title }).first()).toBeVisible();
    });

    test('a story author rejects a contribution from the dashboard', async ({ page, context, request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-rej-author' });
        const contributor = await createTestUser(request, { runId: RUN_ID, suffix: 'mr-rej-contrib' });
        const { story, firstChapter } = await seedStory(request, author, 'MR Reject Story');

        const mrRes = await request.post('/api/chapters', {
            headers: authHeaders(contributor),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'Proposed Episode Two',
                content: 'A continuation the author will decline for the test.',
                submitForMerge: true,
            },
        });
        expect(mrRes.status()).toBe(201);

        await context.addCookies([sessionCookie(author, BASE)]);
        await page.goto('/dashboard/merge-requests');

        const reject = page.getByRole('button', { name: /^reject$/i }).first();
        await expect(reject).toBeVisible();
        await Promise.all([
            page.waitForResponse((r) => /\/api\/merge-requests\/.*\/reject/.test(r.url()) && r.request().method() === 'POST'),
            reject.click(),
        ]);

        await page.getByRole('tab', { name: /rejected/i }).click();
        await expect(page.getByRole('link', { name: story.title }).first()).toBeVisible();
    });
});

test.describe('Commenting works in the browser', () => {
    test('a reader posts a comment on a chapter and sees it appear', async ({ page, context, request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'cmt-author' });
        const { story, firstChapter } = await seedStory(request, author, 'Comment Story');

        const reader = await createTestUser(request, { runId: RUN_ID, suffix: 'cmt-reader' });
        await context.addCookies([sessionCookie(reader, BASE)]);

        await page.goto(`/stories/${story.slug}/chapters/${firstChapter.slug}`);

        const box = page.getByPlaceholder('Add a comment...');
        await expect(box).toBeVisible();
        const text = `What a gripping opening ${Date.now()}`;
        await box.fill(text);
        await page.getByRole('button', { name: /post comment/i }).click();

        // The freshly posted comment renders in the thread.
        await expect(page.getByText(text).first()).toBeVisible();
    });
});

test.describe('Inline branch navigation on the chapter page', () => {
    test('shows the fork when a chapter has continuations, and a dead-end CTA when it does not', async ({ page, request }) => {
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'branch-author' });
        const { story, firstChapter } = await seedStory(request, author, 'Branch Story');

        // Author writes Episode 2 as a continuation of Episode 1.
        const ch2Res = await request.post('/api/chapters', {
            headers: authHeaders(author),
            data: {
                storyId: story._id,
                parentChapterId: firstChapter._id,
                title: 'The Road Onward',
                content: 'The journey continues down an unexpected path.',
            },
        });
        expect(ch2Res.status()).toBe(201);
        const ch2 = (await ch2Res.json()).chapter;

        const inlineForkHeading = page.getByRole('heading', { name: /where this path goes/i });

        // Below lg the inline block is the ONLY route to the branches: there is
        // no right sidebar, and the FAB is sm:hidden. Playwright's default
        // viewport is 1280 (>= lg), so this must be asserted at tablet width.
        await page.setViewportSize({ width: 768, height: 1024 });
        await page.goto(`/stories/${story.slug}/chapters/${firstChapter.slug}`);
        await expect(inlineForkHeading).toBeVisible();
        await expect(page.getByText('The Road Onward').first()).toBeVisible();

        // At lg+ the right sidebar already lists the branches, so the inline
        // block is hidden -- rendering both duplicated the same list on desktop.
        // The branch itself must still be reachable, just via the sidebar.
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect(inlineForkHeading).toBeHidden();
        // filter({ visible: true }), not .first(): lg:hidden only sets
        // display:none, so the inline copy is still in the DOM and precedes the
        // sidebar in document order. .first() would resolve to that hidden node
        // and fail even when the sidebar is rendering the branch correctly.
        await expect(
            page.getByText('The Road Onward').filter({ visible: true }).first()
        ).toBeVisible();

        // Episode 2 is a dead end → the "be the first to continue" CTA appears.
        // Unlike the branch list this is NOT gated: the sidebar has no empty
        // state, so it is the only dead-end prompt at any width.
        await page.goto(`/stories/${story.slug}/chapters/${ch2.slug}`);
        await expect(page.getByRole('heading', { name: /this path ends here/i })).toBeVisible();
        await page.setViewportSize({ width: 768, height: 1024 });
        await expect(page.getByRole('heading', { name: /this path ends here/i })).toBeVisible();
    });
});
