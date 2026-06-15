import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun } from './helpers/auth';

const RUN_ID = `smoke-${Date.now()}`;

test.afterAll(async ({ request }) => {
  await cleanupTestRun(request, RUN_ID);
});

function flipCase(value: string) {
  return value
    .split('')
    .map((char) => {
      if (char >= 'a' && char <= 'z') return char.toUpperCase();
      if (char >= 'A' && char <= 'Z') return char.toLowerCase();
      return char;
    })
    .join('');
}

test('public home and feed APIs respond successfully', async ({ request }) => {
  const [home, stories, chapters] = await Promise.all([
    request.get('/'),
    request.get('/api/stories?limit=3'),
    request.get('/api/chapters/recent?limit=1'),
  ]);

  expect(home.ok()).toBeTruthy();
  expect(stories.ok()).toBeTruthy();
  expect(chapters.ok()).toBeTruthy();

  const storiesBody = await stories.json();
  expect(Array.isArray(storiesBody.stories)).toBeTruthy();
});

test('story author filters work with different username casing', async ({ request }) => {
  // Seed a dedicated author + story rather than sampling the shared feed: the
  // suite runs many spec files in parallel, each churning e2e- fixtures, so a
  // candidate picked from the live feed can be deleted by another worker's
  // cleanup mid-test (intermittent "0 stories" failures). Our own author is
  // touched by nobody else and torn down in afterAll.
  const author = await createTestUser(request, { runId: RUN_ID, suffix: 'smoke-casing' });
  const created = await request.post('/api/stories', {
    headers: { Cookie: author.cookie },
    data: {
      title: `Smoke Casing ${Date.now()}`,
      description: 'Case-insensitive author filter regression.',
      genre: 'Horror',
      chapterTitle: 'C1',
      chapterContent: 'content',
    },
  });
  expect(created.ok()).toBeTruthy();

  const alternateCasing = flipCase(author.username);
  expect(alternateCasing).not.toBe(author.username);

  const [filteredStories, profile, followers] = await Promise.all([
    request.get(`/api/stories?author=${encodeURIComponent(alternateCasing)}&limit=10`),
    request.get(`/api/users/${encodeURIComponent(alternateCasing)}`),
    request.get(`/api/users/${encodeURIComponent(alternateCasing)}/followers`),
  ]);

  expect(filteredStories.ok()).toBeTruthy();
  expect(profile.ok()).toBeTruthy();
  expect(followers.ok()).toBeTruthy();

  const filteredBody = await filteredStories.json();
  expect(filteredBody.stories.length).toBeGreaterThan(0);
  expect(filteredBody.stories.every((story: any) => story.author?._id === author.userId)).toBeTruthy();
});
