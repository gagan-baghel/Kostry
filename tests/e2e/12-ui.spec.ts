/**
 * Browser-level UI E2E — the only specs that actually render the app in a real
 * browser (every other spec exercises the HTTP API via the `request` fixture).
 *
 * Covers: public pages render without runtime errors, protected-route redirects,
 * an authenticated create-story journey through the real form, engagement
 * buttons, and an accessibility smoke pass (headings, image alt text, labelled
 * inputs, named controls).
 */
import { test, expect, type Page } from '@playwright/test';
import { createTestUser, cleanupTestRun, sessionCookie } from './helpers/auth';

const RUN_ID = `ui-${Date.now()}`;
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3100';

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

/** Attach a collector for uncaught page exceptions (hydration/render crashes). */
function trackPageErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    return errors;
}

/**
 * Count <h1>s that are exposed to assistive tech: in the a11y tree (not
 * display:none / visibility:hidden / [hidden]) and non-empty. An sr-only h1
 * counts (correct — it is read by screen readers); a responsive header hidden
 * at the current viewport does not. This is the right notion of "has a heading"
 * rather than pixel visibility.
 */
async function accessibleH1Count(page: Page): Promise<number> {
    return page.evaluate(() =>
        Array.from(document.querySelectorAll('h1')).filter((h) => {
            const s = getComputedStyle(h);
            return (
                s.display !== 'none' &&
                s.visibility !== 'hidden' &&
                !h.hasAttribute('hidden') &&
                (h.textContent || '').trim().length > 0
            );
        }).length
    );
}

/** Accessibility smoke checks runnable on any rendered page without extra deps. */
async function axeSmoke(page: Page) {
    // 1. At least one <h1> exposed to assistive tech (document outline).
    expect(await accessibleH1Count(page), 'page needs an <h1> in the a11y tree').toBeGreaterThanOrEqual(1);

    // 2. Every <img> carries an alt attribute (may be empty for decorative).
    const imagesMissingAlt = await page.locator('img:not([alt])').count();
    expect(imagesMissingAlt, 'all <img> must declare an alt attribute').toBe(0);

    // 3. Every visible, non-hidden form control has an accessible name.
    const unlabeled = await page.evaluate(() => {
        const controls = Array.from(
            document.querySelectorAll('input:not([type=hidden]), textarea, select')
        );
        return controls
            .filter((el) => {
                const id = el.getAttribute('id');
                const hasLabelFor = id ? !!document.querySelector(`label[for="${id}"]`) : false;
                const wrappedInLabel = !!el.closest('label');
                const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
                return !(hasLabelFor || wrappedInLabel || aria);
            })
            .map((el) => el.getAttribute('id') || el.getAttribute('name') || el.tagName);
    });
    expect(unlabeled, 'every form control needs a label or aria-label').toEqual([]);

    // 4. No button/link exposes an empty accessible name.
    const namelessControls = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('button, a[href]'));
        return els
            .filter((el) => {
                const text = (el.textContent || '').trim();
                const aria = el.getAttribute('aria-label');
                const title = el.getAttribute('title');
                const hasImgAlt = !!el.querySelector('img[alt]:not([alt=""])');
                // Only count visible elements.
                const rect = (el as HTMLElement).getBoundingClientRect();
                const visible = rect.width > 0 && rect.height > 0;
                return visible && !text && !aria && !title && !hasImgAlt;
            })
            .map((el) => el.outerHTML.slice(0, 80));
    });
    expect(namelessControls, 'buttons/links must have an accessible name').toEqual([]);
}

test.describe('Public pages render in a real browser', () => {
    for (const path of ['/', '/explore', '/login', '/terms', '/privacy', '/cookies']) {
        test(`${path} renders with a visible heading and no uncaught errors`, async ({ page }) => {
            const errors = trackPageErrors(page);
            const resp = await page.goto(path, { waitUntil: 'domcontentloaded' });
            expect(resp?.status(), `${path} should respond 2xx`).toBeLessThan(400);
            expect(await accessibleH1Count(page), `${path} needs an <h1>`).toBeGreaterThanOrEqual(1);
            expect(errors, `${path} threw uncaught errors: ${errors.join(' | ')}`).toEqual([]);
        });
    }

    test('login page shows the Google sign-in heading', async ({ page }) => {
        await page.goto('/login');
        await expect(page.getByRole('heading', { name: /continue with google/i })).toBeVisible();
    });

    test('404 page renders for an unknown route', async ({ page }) => {
        const resp = await page.goto('/this-route-does-not-exist-xyz-9999');
        expect(resp?.status()).toBe(404);
        expect(await accessibleH1Count(page), '404 page needs an <h1>').toBeGreaterThanOrEqual(1);
    });
});

test.describe('Protected routes redirect unauthenticated visitors to /login', () => {
    for (const path of ['/create', '/bookmarks', '/notifications', '/settings/profile']) {
        test(`${path} → /login`, async ({ page }) => {
            await page.goto(path);
            await expect(page).toHaveURL(/\/login(\?|$)/);
        });
    }
});

test.describe('Accessibility smoke', () => {
    test('home page passes a11y smoke', async ({ page }) => {
        await page.goto('/');
        await axeSmoke(page);
    });

    test('login page passes a11y smoke', async ({ page }) => {
        await page.goto('/login');
        await axeSmoke(page);
    });
});

test.describe('Authenticated create-story journey (UI)', () => {
    test('a writer can create a story through the form and see it published', async ({ page, context, request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'ui-create' });
        await context.addCookies([sessionCookie(user, BASE)]);

        const errors = trackPageErrors(page);
        await page.goto('/create');

        // Step 1 — story details. Labels are associated, so getByLabel is stable.
        await expect(page.getByRole('heading', { name: /create new story/i })).toBeVisible();
        const title = `UI Journey Story ${Date.now()}`;
        await page.getByLabel('STORY NAME').fill(title);
        await page.getByLabel('ABOUT').fill('A story created end-to-end through the real UI.');
        await page.getByRole('button', { name: 'Continue' }).click();

        // Step 2 — first chapter (publish button is disabled under 100 chars).
        await page.getByLabel('EPISODE NAME').fill('Chapter One');
        await page.getByLabel('EPISODE CONTENT').fill('x'.repeat(150));
        const publish = page.getByRole('button', { name: /launch universe/i });
        await expect(publish).toBeEnabled();
        await publish.click();

        // Lands on the new story page with the title rendered.
        await expect(page).toHaveURL(/\/stories\/.+/, { timeout: 15_000 });
        await expect(page.getByText(title, { exact: false }).first()).toBeVisible();
        expect(errors, `create journey threw: ${errors.join(' | ')}`).toEqual([]);
    });

    test('publish button stays disabled until the chapter reaches 100 characters', async ({ page, context, request }) => {
        const user = await createTestUser(request, { runId: RUN_ID, suffix: 'ui-guard' });
        await context.addCookies([sessionCookie(user, BASE)]);

        await page.goto('/create');
        await page.getByLabel('STORY NAME').fill('Guard Story');
        await page.getByLabel('ABOUT').fill('Validates the min-length guard.');
        await page.getByRole('button', { name: 'Continue' }).click();

        await page.getByLabel('EPISODE NAME').fill('C1');
        await page.getByLabel('EPISODE CONTENT').fill('too short');
        await expect(page.getByRole('button', { name: /launch universe/i })).toBeDisabled();
    });
});

test.describe('Engagement controls work in the browser', () => {
    test('a reader can like a story from a card', async ({ page, context, request }) => {
        // Seed a story owned by an author.
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'ui-like-author' });
        const created = await request.post('/api/stories', {
            headers: { Cookie: author.cookie },
            data: {
                title: `Likeable ${Date.now()}`,
                description: 'A story to like from the UI.',
                genre: 'Horror',
                chapterTitle: 'C1',
                chapterContent: 'content',
            },
        });
        expect(created.ok()).toBe(true);
        const { story } = await created.json();

        const reader = await createTestUser(request, { runId: RUN_ID, suffix: 'ui-like-reader' });
        await context.addCookies([sessionCookie(reader, BASE)]);

        await page.goto(`/stories/${story.slug}`);
        const likeButton = page.getByRole('button', { name: /^like (story|chapter)$/i }).first();
        await expect(likeButton).toBeVisible();
        await likeButton.click();
        // After liking, the same control flips to an "Unlike" accessible name.
        await expect(page.getByRole('button', { name: /^unlike (story|chapter)$/i }).first()).toBeVisible();
    });
});
