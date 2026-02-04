import { test, expect, APIRequestContext, Page } from '@playwright/test';

const USERS = {
  gagan: { email: 'gagan@gmail.com', password: '12345678' },
  stan: { email: 'stan@gmail.com', password: '12345678' },
};

function extractCookie(setCookieHeader: string | string[] | undefined, name: string): string | null {
  if (!setCookieHeader) return null;
  const headers = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const match = headers.find((value) => value.startsWith(`${name}=`));
  if (!match) return null;
  const value = match.split(';')[0]?.split('=')[1];
  return value || null;
}

async function loginViaApi(request: APIRequestContext, page: Page | null, email: string, password: string) {
  const res = await request.post('/api/auth/login', {
    data: { email, password },
  });
  expect(res.ok()).toBeTruthy();
  const data = await res.json();

  const setCookie = res.headers()['set-cookie'];
  const authCookie = extractCookie(setCookie, 'kostry_token');
  const csrfCookie = extractCookie(setCookie, 'kostry_csrf');
  expect(authCookie).toBeTruthy();
  expect(csrfCookie).toBeTruthy();

  if (page) {
    await page.context().addCookies([
      {
        name: 'kostry_token',
        value: authCookie as string,
        domain: 'localhost',
        path: '/',
      },
      {
        name: 'kostry_csrf',
        value: csrfCookie as string,
        domain: 'localhost',
        path: '/',
      }
    ]);
  }

  const cookieHeader = `kostry_token=${authCookie}; kostry_csrf=${csrfCookie}`;

  return { cookieHeader, csrfToken: csrfCookie as string, user: data.user };
}

async function createStory(request: APIRequestContext, auth: { cookieHeader: string; csrfToken: string }, title: string) {
  const res = await request.post('/api/stories', {
    headers: {
      Cookie: auth.cookieHeader,
      'x-csrf-token': auth.csrfToken,
      'Content-Type': 'application/json'
    },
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
  test('Login via token shows Home and allows navigation to profile', async ({ page, request }) => {
    const { user } = await loginViaApi(request, page, USERS.gagan.email, USERS.gagan.password);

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

  test('Follow/unfollow via API reflects in profile stats', async ({ page, request }) => {
    const gaganAuth = await loginViaApi(request, page, USERS.gagan.email, USERS.gagan.password);
    const stanAuth = await loginViaApi(request, null, USERS.stan.email, USERS.stan.password);

    // Gagan follows Stan
    const followRes = await request.post(`/api/users/${stanAuth.user.username}/follow`, {
      headers: {
        Cookie: gaganAuth.cookieHeader,
        'x-csrf-token': gaganAuth.csrfToken,
      },
    });
    expect(followRes.ok()).toBeTruthy();

    await page.goto(`/profile/${stanAuth.user.username}`);
    await expect(page.getByText('Followers')).toBeVisible();

    // Unfollow to clean up
    const unfollowRes = await request.post(`/api/users/${stanAuth.user.username}/follow`, {
      headers: {
        Cookie: gaganAuth.cookieHeader,
        'x-csrf-token': gaganAuth.csrfToken,
      },
    });
    expect(unfollowRes.ok()).toBeTruthy();
  });

  test('Story creation persists tags and appears in story page', async ({ page, request }) => {
    const auth = await loginViaApi(request, page, USERS.gagan.email, USERS.gagan.password);
    const title = `PW Story ${Date.now()}`;
    const story = await createStory(request, auth, title);

    await page.goto(`/stories/${story.slug}`);
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText('#test', { exact: true })).toBeVisible();
  });

  test('Merge request submit + accept flow (API)', async ({ request }) => {
    const gaganAuth = await loginViaApi(request, null, USERS.gagan.email, USERS.gagan.password);
    const stanAuth = await loginViaApi(request, null, USERS.stan.email, USERS.stan.password);

    const story = await createStory(request, gaganAuth, `MR Story ${Date.now()}`);

    // Get canonical Chapter 1
    const chapterRes = await request.get(`/api/stories/${story.slug}/chapters`);
    expect(chapterRes.ok()).toBeTruthy();
    const chapterData = await chapterRes.json();
    const parentChapterId = chapterData.chapters[0]._id;

    // Stan submits a merge request (pending chapter)
    const submitRes = await request.post('/api/chapters', {
      headers: {
        Cookie: stanAuth.cookieHeader,
        'x-csrf-token': stanAuth.csrfToken,
        'Content-Type': 'application/json'
      },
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
    const acceptRes = await request.post(`/api/merge-requests/${submitData.mergeRequest._id}/accept`, {
      headers: {
        Cookie: gaganAuth.cookieHeader,
        'x-csrf-token': gaganAuth.csrfToken,
      },
    });
    expect(acceptRes.ok()).toBeTruthy();
  });
});
