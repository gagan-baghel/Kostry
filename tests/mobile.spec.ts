import { test, expect, Page, Browser } from '@playwright/test';
import { clerk } from '@clerk/testing/playwright';

const USERS = {
  gagan: {
    email: process.env.TEST_USER_GAGAN_EMAIL || 'gagan@gmail.com',
    password: process.env.TEST_USER_GAGAN_PASSWORD || '12345678',
  },
  stan: {
    email: process.env.TEST_USER_STAN_EMAIL || 'stan@gmail.com',
    password: process.env.TEST_USER_STAN_PASSWORD || '12345678',
  },
};

async function loginViaClerk(page: Page, email: string, password: string) {
  await page.goto('/');
  await clerk.signIn({
    page,
    signInParams: {
      strategy: 'password',
      identifier: email,
      password,
    },
  });
}

async function getAuthedUser(page: Page) {
  const res = await page.request.get('/api/auth/me');
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  return data.user;
}

async function createStory(page: Page, title: string) {
  const res = await page.request.post('/api/stories', {
    data: {
      title,
      description: 'Playwright test story',
      genre: 'Fantasy',
      tags: ['test', 'playwright'],
      chapterTitle: 'Chapter 1',
      chapterContent: 'Once upon a time...'
    }
  });
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  return data.story;
}

async function newSignedInPage(browser: Browser, email: string, password: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await loginViaClerk(page, email, password);
  const user = await getAuthedUser(page);
  return { context, page, user };
}

test.describe('Mobile UI smoke checks', () => {
  test('Home loads and trending list renders', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
    await expect(page.getByText('Trending Now')).toBeVisible();
  });

  test('Explore loads and search input works', async ({ page }) => {
    await page.goto('/explore');
    await expect(page.getByRole('heading', { name: 'Explore' })).toBeVisible();
    await page.getByRole('button', { name: 'Open search' }).click();
    await page.getByPlaceholder('Search stories...').fill('test');
    await expect(page.getByPlaceholder('Search stories...')).toHaveValue('test');
  });

  test('Notifications page prompts login when not authenticated', async ({ page }) => {
    await page.goto('/notifications');
    await expect(page.getByText('Sign in to see notifications')).toBeVisible();
  });
});

test.describe('Authenticated mobile flows', () => {
  test('Login via Clerk shows Home and allows navigation to profile', async ({ page }) => {
    await loginViaClerk(page, USERS.gagan.email, USERS.gagan.password);
    const user = await getAuthedUser(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();

    // Use bottom nav profile link (mobile-first)
    await page.evaluate(() => window.scrollTo(0, 0));
    const profileLink = page.getByRole('link', { name: 'Profile' });
    await expect(profileLink).toBeVisible({ timeout: 20000 });
    await profileLink.click();
    const encodedUsername = encodeURIComponent(user.username);
    await expect(page).toHaveURL(new RegExp(`/profile/${encodedUsername}`));
  });

  test('Follow/unfollow via API reflects in profile stats', async ({ browser, page }) => {
    await loginViaClerk(page, USERS.gagan.email, USERS.gagan.password);
    const gaganUser = await getAuthedUser(page);
    const { context: stanContext, page: stanPage, user: stanUser } = await newSignedInPage(
      browser,
      USERS.stan.email,
      USERS.stan.password
    );

    // Gagan follows Stan
    const followRes = await page.request.post(`/api/users/${stanUser.username}/follow`);
    expect(followRes.ok()).toBeTruthy();

    await page.goto(`/profile/${stanUser.username}`);
    await expect(page.getByText('Followers')).toBeVisible();

    // Unfollow to clean up
    const unfollowRes = await page.request.post(`/api/users/${stanUser.username}/follow`);
    expect(unfollowRes.ok()).toBeTruthy();

    await stanContext.close();
  });

  test('Story creation persists tags and appears in story page', async ({ page }) => {
    await loginViaClerk(page, USERS.gagan.email, USERS.gagan.password);
    const title = `PW Story ${Date.now()}`;
    const story = await createStory(page, title);

    await page.goto(`/stories/${story.slug}`);
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText('#test', { exact: true })).toBeVisible();
  });

  test('Merge request submit + accept flow (API)', async ({ browser }) => {
    const { context: gaganContext, page: gaganPage } = await newSignedInPage(
      browser,
      USERS.gagan.email,
      USERS.gagan.password
    );
    const { context: stanContext, page: stanPage } = await newSignedInPage(
      browser,
      USERS.stan.email,
      USERS.stan.password
    );

    const story = await createStory(gaganPage, `MR Story ${Date.now()}`);

    // Get canonical Chapter 1
    const chapterRes = await gaganPage.request.get(`/api/stories/${story.slug}/chapters`);
    expect(chapterRes.ok()).toBeTruthy();
    const chapterData = await chapterRes.json();
    const parentChapterId = chapterData.chapters[0]._id;

    // Stan submits a merge request (pending chapter)
    const submitRes = await stanPage.request.post('/api/chapters', {
      data: {
        storyId: story._id,
        parentChapterId,
        title: 'Stan MR Chapter',
        content: 'A branching path',
        submitForMerge: true,
      },
    });
    expect(submitRes.ok()).toBeTruthy();
    const submitData = await submitRes.json();

    // Gagan accepts
    const acceptRes = await gaganPage.request.post(`/api/merge-requests/${submitData.mergeRequest._id}/accept`);
    expect(acceptRes.ok()).toBeTruthy();

    await gaganContext.close();
    await stanContext.close();
  });
});
