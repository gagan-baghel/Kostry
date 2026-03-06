import { expect, test } from '@playwright/test';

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
  const storiesResponse = await request.get('/api/stories?limit=10');
  expect(storiesResponse.ok()).toBeTruthy();

  const storiesBody = await storiesResponse.json();
  const candidate = (storiesBody.stories || []).find((story: any) => {
    const username = story.author?.username;
    return typeof username === 'string' && /[A-Za-z]/.test(username);
  });

  if (!candidate) {
    test.skip(true, 'A visible author with alphabetical characters is required for this regression test.');
    return;
  }

  const originalUsername = candidate.author.username as string;
  const alternateCasing = flipCase(originalUsername);
  expect(alternateCasing).not.toBe(originalUsername);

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
  expect(filteredBody.stories.every((story: any) => story.author?._id === candidate.author._id)).toBeTruthy();
});
