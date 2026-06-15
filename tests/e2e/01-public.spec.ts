/**
 * Public API — no authentication required.
 * Tests every read endpoint that must work for anonymous visitors.
 */
import { expect, test } from '@playwright/test';
import { createTestUser, cleanupTestRun } from './helpers/auth';

const RUN_ID = `public-${Date.now()}`;

test.afterAll(async ({ request }) => {
    await cleanupTestRun(request, RUN_ID);
});

function flipCase(value: string) {
    return value
        .split('')
        .map((c) => (c >= 'a' && c <= 'z' ? c.toUpperCase() : c >= 'A' && c <= 'Z' ? c.toLowerCase() : c))
        .join('');
}

test.describe('public feed', () => {
    test('home page renders', async ({ request }) => {
        const res = await request.get('/');
        expect(res.ok()).toBe(true);
    });

    test('GET /api/stories returns array', async ({ request }) => {
        const res = await request.get('/api/stories?limit=5');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.stories)).toBe(true);
        expect(body.stories.length).toBeLessThanOrEqual(5);
    });

    test('GET /api/stories pagination fields are present', async ({ request }) => {
        const res = await request.get('/api/stories?limit=3');
        const body = await res.json();
        expect(body.pagination).toBeDefined();
        expect(typeof body.pagination.total).toBe('number');
        expect(typeof body.pagination.limit).toBe('number');
    });

    test('GET /api/stories?sort=trending', async ({ request }) => {
        const res = await request.get('/api/stories?sort=trending&limit=5');
        expect(res.ok()).toBe(true);
    });

    test('GET /api/stories?sort=popular', async ({ request }) => {
        const res = await request.get('/api/stories?sort=popular&limit=5');
        expect(res.ok()).toBe(true);
    });

    test('GET /api/stories?sort=new', async ({ request }) => {
        const res = await request.get('/api/stories?sort=new&limit=5');
        expect(res.ok()).toBe(true);
    });

    test('GET /api/stories?genre= filters correctly', async ({ request }) => {
        const res = await request.get('/api/stories?genre=Fantasy&limit=10');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        for (const story of body.stories) {
            expect(story.genre).toBe('Fantasy');
        }
    });

    test('GET /api/stories?search= returns results', async ({ request }) => {
        const res = await request.get('/api/stories?search=the&limit=5');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.stories)).toBe(true);
    });

    test('GET /api/stories?search= with single char is handled', async ({ request }) => {
        const res = await request.get('/api/stories?search=a&limit=5');
        expect(res.ok()).toBe(true);
    });

    test('GET /api/stories exposes isLiked=false and isBookmarked=false for anonymous users', async ({ request }) => {
        const res = await request.get('/api/stories?limit=3');
        const body = await res.json();
        for (const story of body.stories) {
            expect(story.isLiked).toBe(false);
            expect(story.isBookmarked).toBe(false);
        }
    });

    test('GET /api/stories?author= non-existent returns empty list', async ({ request }) => {
        const res = await request.get('/api/stories?author=definitelynotauserxyz999');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.stories).toHaveLength(0);
    });

    test('GET /api/chapters/recent returns array', async ({ request }) => {
        const res = await request.get('/api/chapters/recent?limit=5');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.chapters)).toBe(true);
    });

    test('GET /api/stories/trending returns array', async ({ request }) => {
        const res = await request.get('/api/stories/trending');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.stories)).toBe(true);
    });
});

test.describe('public author lookups', () => {
    test('case-insensitive author filter works', async ({ request }) => {
        // Seed our own author + story instead of sampling the shared feed, which
        // other parallel spec files mutate and clean up concurrently (a sampled
        // candidate can vanish mid-test). This author is isolated to RUN_ID.
        const author = await createTestUser(request, { runId: RUN_ID, suffix: 'casing' });
        const created = await request.post('/api/stories', {
            headers: { Cookie: author.cookie },
            data: {
                title: `Casing Filter ${Date.now()}`,
                description: 'Case-insensitive author filter regression.',
                genre: 'Horror',
                chapterTitle: 'C1',
                chapterContent: 'content',
            },
        });
        expect(created.ok()).toBe(true);

        const flipped = flipCase(author.username);

        const [filtered, profile] = await Promise.all([
            request.get(`/api/stories?author=${encodeURIComponent(flipped)}&limit=5`),
            request.get(`/api/users/${encodeURIComponent(flipped)}`),
        ]);

        expect(filtered.ok()).toBe(true);
        expect(profile.ok()).toBe(true);

        const filteredBody = await filtered.json();
        expect(filteredBody.stories.length).toBeGreaterThan(0);
        expect(filteredBody.stories.every((s: any) => s.author._id === author.userId)).toBe(true);
    });

    test('non-existent user returns 404', async ({ request }) => {
        const res = await request.get('/api/users/absolutelynonexistentuserxyz9999');
        expect(res.status()).toBe(404);
    });
});

test.describe('public story detail', () => {
    test('GET /api/stories/:slug returns story', async ({ request }) => {
        const listRes = await request.get('/api/stories?limit=1');
        const listBody = await listRes.json();
        test.skip(listBody.stories.length === 0, 'no published stories in DB');
        const slug = listBody.stories[0].slug;

        const res = await request.get(`/api/stories/${slug}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.story.slug).toBe(slug);
    });

    test('GET /api/stories/nonexistent returns 404', async ({ request }) => {
        const res = await request.get('/api/stories/this-slug-does-not-exist-xyz-9999');
        expect(res.status()).toBe(404);
    });
});

test.describe('public user endpoints', () => {
    test('GET /api/users/username-check with taken username', async ({ request }) => {
        const listRes = await request.get('/api/stories?limit=1');
        const listBody = await listRes.json();
        test.skip(!listBody.stories[0]?.author?.username, 'need a visible username');
        const username = listBody.stories[0].author.username;

        const res = await request.get(`/api/users/username-check?username=${encodeURIComponent(username)}`);
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.available).toBe(false);
    });

    test('GET /api/users/username-check with free username', async ({ request }) => {
        const res = await request.get('/api/users/username-check?username=definitely_free_xyz99887766');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(body.available).toBe(true);
    });

    test('GET /api/users/search returns array', async ({ request }) => {
        const res = await request.get('/api/users/search?q=a&limit=5');
        expect(res.ok()).toBe(true);
        const body = await res.json();
        expect(Array.isArray(body.users)).toBe(true);
    });
});

test.describe('middleware — protected page redirects', () => {
    const protectedPaths = [
        '/dashboard/merge-requests',
        '/settings/profile',
        '/bookmarks',
        '/notifications',
        '/create',
    ];

    for (const path of protectedPaths) {
        test(`${path} redirects unauthenticated visitors to /login`, async ({ request }) => {
            const res = await request.get(path, { maxRedirects: 0 });
            expect([301, 302, 307, 308]).toContain(res.status());
            const location = res.headers()['location'] || '';
            expect(location).toContain('/login');
        });
    }
});
