import { URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';

const port = process.env.E2E_PORT || '3100';
const baseURL = `http://localhost:${port}`;

function flipCase(value) {
    return value
        .split('')
        .map((char) => {
            if (char >= 'a' && char <= 'z') return char.toUpperCase();
            if (char >= 'A' && char <= 'Z') return char.toLowerCase();
            return char;
        })
        .join('');
}

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 5000) {
    const signal = AbortSignal.timeout(timeoutMs);
    return fetch(url, { ...init, signal });
}

function startServer() {
    const hasBuild = existsSync(path.join(process.cwd(), '.next', 'BUILD_ID'));
    assert(
        process.env.E2E_REQUIRE_BUILD !== '1' || hasBuild,
        'Build the production app before running this smoke test.',
    );
    const command = hasBuild
        ? ['run', 'start', '--', '--hostname', 'localhost', '--port', port]
        : ['run', 'dev', '--', '--hostname', 'localhost', '--port', port];
    const child = spawn('npm', command, {
        cwd: process.cwd(),
        env: { ...process.env, PORT: port },
        stdio: ['ignore', 'pipe', 'pipe'],
        // Own process group. `npm run dev|start` execs the real server as a
        // GRANDCHILD, so signalling `npm` alone leaves it running, still holding
        // the stdout/stderr pipes this process is reading. Node then keeps those
        // handles alive and never exits — the script finishes its assertions and
        // hangs forever, which is exactly how it stalled on CI.
        detached: true,
    });

    let output = '';
    const capture = (chunk) => {
        output += chunk.toString();
        if (output.length > 12000) {
            output = output.slice(-12000);
        }
    };

    child.stdout.on('data', capture);
    child.stderr.on('data', capture);

    return {
        child,
        getOutput() {
            return output;
        },
    };
}

// Signal the whole process group (negative pid) so the real server dies with
// npm. Falls back to the direct child if the group is already gone.
function signalTree(child, signal) {
    try {
        process.kill(-child.pid, signal);
    } catch {
        try {
            child.kill(signal);
        } catch {
            /* already dead */
        }
    }
}

async function stopServer(child) {
    if (!child || child.exitCode !== null) return;
    signalTree(child, 'SIGTERM');
    for (let attempt = 0; attempt < 20; attempt += 1) {
        if (child.exitCode !== null) break;
        await delay(250);
    }
    if (child.exitCode === null) signalTree(child, 'SIGKILL');
    // Detach the pipes explicitly. Even after the group dies, a lingering open
    // fd would keep the event loop alive and hold the process open.
    child.stdout?.destroy();
    child.stderr?.destroy();
    child.unref();
}

async function waitForServer(child, getOutput) {
    let lastError = null;
    for (let attempt = 0; attempt < 90; attempt += 1) {
        if (child.exitCode !== null) {
            throw new Error(`Server exited early with code ${child.exitCode}\n${getOutput()}`);
        }
        try {
            const response = await fetchWithTimeout(`${baseURL}/`);
            if (response.ok) {
                return;
            }
            lastError = new Error(`Server responded with ${response.status}`);
        } catch (error) {
            lastError = error;
        }
        await delay(1000);
    }
    throw new Error(`Timed out waiting for server.\n${lastError}\n${getOutput()}`);
}

async function getJson(pathname) {
    const response = await fetchWithTimeout(`${baseURL}${pathname}`);
    return {
        response,
        body: await response.json().catch(() => null),
    };
}

async function run() {
    const mongoUrl = new URL(process.env.MONGODB_URI || 'mongodb://invalid');
    assert(
        ['localhost', '127.0.0.1', '[::1]'].includes(mongoUrl.hostname),
        'E2E requires an explicitly configured local MongoDB instance.',
    );
    assert(
        /^kostry_e2e(?:_|$)/.test(process.env.MONGODB_DB || ''),
        'E2E requires a disposable MONGODB_DB named kostry_e2e or kostry_e2e_*.',
    );
    const { child, getOutput } = startServer();

    try {
        await waitForServer(child, getOutput);

        const [home, stories, chapters] = await Promise.all([
            fetchWithTimeout(`${baseURL}/`),
            getJson('/api/stories?limit=10'),
            getJson('/api/chapters/recent?limit=1'),
        ]);

        assert(home.ok, `GET / failed with ${home.status}`);
        const crossOriginLogin = await fetchWithTimeout(`${baseURL}/api/auth/google`, {
            method: 'POST',
            headers: { origin: 'https://attacker.invalid', 'content-type': 'application/json' },
            body: '{}',
        });
        assert(crossOriginLogin.status === 403, 'Login must reject cross-origin requests');
        const plainLogin = await fetchWithTimeout(`${baseURL}/api/auth/google`, {
            method: 'POST',
            headers: { 'content-type': 'text/plain' },
            body: '{}',
        });
        assert(plainLogin.status === 415, 'Login must reject text/plain payloads');
        const invalidCursor = Buffer.from(JSON.stringify({ values: null })).toString('base64url');
        assert(
            (await getJson(`/api/stories?cursor=${invalidCursor}`)).response.status === 400,
            'Malformed cursors must not cause server errors',
        );
        // Unknown sort names (including inherited object keys) fall back to the default order.
        for (const sort of ['constructor', 'toString', 'bogus']) {
            const sorted = await getJson(`/api/stories?sort=${sort}&limit=1`);
            assert(sorted.response.ok, `GET /api/stories?sort=${sort} failed with ${sorted.response.status}`);
        }
        assert(
            stories.response.ok,
            `GET /api/stories failed with ${stories.response.status}: ${JSON.stringify(stories.body)}`,
        );
        assert(
            chapters.response.ok,
            `GET /api/chapters/recent failed with ${chapters.response.status}: ${JSON.stringify(chapters.body)}`,
        );
        const health = await getJson('/api/health');
        assert(
            health.response.ok && health.body?.database === 'up',
            `GET /api/health failed with ${health.response.status}: ${JSON.stringify(health.body)}`,
        );

        const storyList = Array.isArray(stories.body?.stories) ? stories.body.stories : [];
        const candidate = storyList.find((story) => {
            const username = story?.author?.username;
            return typeof username === 'string' && /[A-Za-z]/.test(username);
        });

        if (candidate) {
            const originalUsername = candidate.author.username;
            const alternateCasing = flipCase(originalUsername);

            assert(
                alternateCasing !== originalUsername,
                `Unable to derive alternate casing from "${originalUsername}"`,
            );

            const [filteredStories, profile, followers] = await Promise.all([
                getJson(`/api/stories?author=${encodeURIComponent(alternateCasing)}&limit=10`),
                getJson(`/api/users/${encodeURIComponent(alternateCasing)}`),
                getJson(`/api/users/${encodeURIComponent(alternateCasing)}/followers`),
            ]);

            assert(
                filteredStories.response.ok,
                `Case-insensitive author filter failed with ${filteredStories.response.status}: ${JSON.stringify(filteredStories.body)}`,
            );
            assert(
                profile.response.ok,
                `Case-insensitive profile lookup failed with ${profile.response.status}: ${JSON.stringify(profile.body)}`,
            );
            assert(
                followers.response.ok,
                `Case-insensitive followers lookup failed with ${followers.response.status}: ${JSON.stringify(followers.body)}`,
            );

            const filteredList = Array.isArray(filteredStories.body?.stories) ? filteredStories.body.stories : [];
            assert(filteredList.length > 0, 'Case-insensitive author filter returned no stories');
            assert(
                filteredList.every((story) => story?.author?._id === candidate.author._id),
                'Case-insensitive author filter returned stories from the wrong author',
            );
        } else {
            console.warn(
                'Skipping case-insensitive author smoke check because no visible author username with letters was available.',
            );
        }

        await runAuthenticatedFlows();

        process.stdout.write('E2E smoke checks passed.\n');
    } finally {
        await stopServer(child);
    }
}

// Same token lib/auth/token.ts issues: HS256 over the raw JWT_SECRET string.
function mintSessionToken(userId, secret) {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: userId, iat: now, exp: now + 3600, v: 0 })}`;
    return `${unsigned}.${createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
}

/**
 * Signed-in flows: publish, edit, comment, delete a comment thread, delete the
 * account. These WRITE, so they only run when E2E_AUTH_FLOWS=1 (CI sets it,
 * against its throwaway replica set). Never point that at a real database.
 */
async function runAuthenticatedFlows() {
    if (process.env.E2E_AUTH_FLOWS !== '1') {
        console.warn('Skipping authenticated flows: set E2E_AUTH_FLOWS=1 against a throwaway database to run them.');
        return;
    }
    const secret = process.env.JWT_SECRET?.trim();
    assert(secret, 'E2E_AUTH_FLOWS=1 needs JWT_SECRET');

    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || undefined });
    try {
        const db = mongoose.connection.db;
        const username = `e2e_${Date.now()}`;
        const now = new Date();
        const { insertedId: userId } = await db.collection('users').insertOne({
            username,
            email: `${username}@example.com`,
            googleId: `google-${username}`,
            displayName: 'E2E Writer',
            tokenVersion: 0,
            role: 'writer',
            visibility: 'public',
            achievements: [],
            mutedAuthors: [],
            moderation: { status: 'active', loginBlocked: false },
            onboardingCompletedAt: now,
            createdAt: now,
            updatedAt: now,
        });
        const cookie = `kostry_session=${mintSessionToken(userId.toString(), secret)}`;

        // First hits compile routes when the server is `next dev`, hence 30s.
        const api = async (method, pathname, body) => {
            const response = await fetchWithTimeout(
                `${baseURL}${pathname}`,
                {
                    method,
                    headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
                    body: body ? JSON.stringify(body) : undefined,
                },
                30000,
            );
            return { status: response.status, body: await response.json().catch(() => null) };
        };
        const expectStatus = (result, status, label) =>
            assert(
                result.status === status,
                `${label} returned ${result.status}, expected ${status}: ${JSON.stringify(result.body)}`,
            );

        const me = await api('GET', '/api/auth/me');
        expectStatus(me, 200, 'GET /api/auth/me');
        assert(me.body?.user?.username === username, 'GET /api/auth/me returned the wrong user');

        const created = await api('POST', '/api/stories', {
            title: 'E2E story',
            description: 'Written by the smoke test.',
            genre: 'Fantasy',
            tags: [],
            chapterTitle: 'Opening',
            chapterContent: 'Once upon a time. '.repeat(10),
        });
        expectStatus(created, 201, 'POST /api/stories');
        const storyId = created.body.story._id;

        const renamed = await api('PUT', `/api/stories/${storyId}`, { title: 'E2E story, renamed' });
        expectStatus(renamed, 200, 'PUT /api/stories/:id');
        assert(renamed.body?.story?.title === 'E2E story, renamed', 'Story title was not updated');

        const root = await db
            .collection('chapters')
            .findOne({ story: new mongoose.Types.ObjectId(storyId), parentChapter: null });
        assert(root, 'Story was created without its first chapter');
        const rootId = root._id.toString();

        const likes = await Promise.all(
            Array.from({ length: 8 }, () => api('POST', '/api/likes', { storyId, liked: true })),
        );
        likes.forEach((result) => expectStatus(result, 200, 'concurrent idempotent like'));
        assert(
            (await db
                .collection('likes')
                .countDocuments({ user: userId, target: new mongoose.Types.ObjectId(storyId) })) === 1,
            'Concurrent likes created duplicate records',
        );
        assert(
            (await db.collection('stories').findOne({ _id: new mongoose.Types.ObjectId(storyId) })).stats.totalLikes ===
                1,
            'Concurrent likes drifted the counter',
        );
        const unlikes = await Promise.all(
            Array.from({ length: 8 }, () => api('POST', '/api/likes', { storyId, liked: false })),
        );
        unlikes.forEach((result) => expectStatus(result, 200, 'concurrent idempotent unlike'));
        assert(
            (await db.collection('stories').findOne({ _id: new mongoose.Types.ObjectId(storyId) })).stats.totalLikes ===
                0,
            'Concurrent unlikes drifted the counter',
        );

        const nullBody = await fetchWithTimeout(`${baseURL}/api/chapters`, {
            method: 'POST',
            headers: { cookie, 'content-type': 'application/json' },
            body: 'null',
        });
        assert(nullBody.status === 400, 'null JSON must return 400');

        const revised = 'A revised opening. '.repeat(10).trim();
        expectStatus(
            await api('PUT', `/api/chapters/${rootId}`, { title: 'Opening, revised', content: revised }),
            200,
            'PUT /api/chapters/:id',
        );
        const reread = await api('GET', `/api/chapters/${rootId}`);
        expectStatus(reread, 200, 'GET /api/chapters/:id');
        assert(reread.body?.chapter?.content === revised, 'Chapter edit did not persist');
        assert(reread.body?.chapter?.slug === root.slug, 'Chapter edit changed the slug');

        // Continuing a chapter runs the archived-ancestor check inside a transaction.
        const continued = await api('POST', '/api/chapters', {
            storyId,
            parentChapterId: rootId,
            title: 'Chapter two',
            content: 'And then. '.repeat(15),
            submitForMerge: true,
        });
        expectStatus(continued, 201, 'POST /api/chapters (continue)');
        assert(continued.body?.chapter?.parentChapter === rootId, 'Continuation was not attached to the first chapter');

        const comment = await api('POST', '/api/comments', {
            targetType: 'chapter',
            targetId: rootId,
            content: 'First!',
        });
        expectStatus(comment, 201, 'POST /api/comments');
        const reply = await api('POST', '/api/comments', {
            targetType: 'chapter',
            targetId: rootId,
            content: 'A reply',
            parentComment: comment.body.comment._id,
        });
        expectStatus(reply, 201, 'POST /api/comments (reply)');
        const removed = await api('DELETE', `/api/comments?id=${comment.body.comment._id}`);
        expectStatus(removed, 200, 'DELETE /api/comments');
        assert(
            removed.body?.deleted === 2,
            `Deleting a comment removed ${removed.body?.deleted} comments, expected it and its reply`,
        );
        const remaining = await api('GET', `/api/comments?targetType=chapter&targetId=${rootId}`);
        assert(remaining.body?.comments?.length === 0, 'Deleted comments are still listed');
        assert(
            (await db.collection('chapters').findOne({ _id: root._id })).stats.comments === 0,
            'Comment deletion drifted the chapter counter',
        );

        const seededComments = Array.from({ length: 105 }, (_, index) => ({
            targetType: 'chapter',
            targetId: root._id,
            author: userId,
            content: `Comment ${index}`,
            likes: 0,
            createdAt: new Date(now.getTime() + index),
            updatedAt: now,
        }));
        await db.collection('comments').insertMany(seededComments);
        const firstPage = await api('GET', `/api/comments?targetType=chapter&targetId=${rootId}&limit=100`);
        assert(
            firstPage.body.comments.length === 100 && firstPage.body.pagination.nextCursor,
            'Comment pagination must return a continuation cursor',
        );
        const secondPage = await api(
            'GET',
            `/api/comments?targetType=chapter&targetId=${rootId}&limit=100&cursor=${firstPage.body.pagination.nextCursor}`,
        );
        assert(
            secondPage.body.comments.length === 5 && secondPage.body.pagination.nextCursor === null,
            'Comment pagination must terminate without skipping records',
        );

        const chapterPath = `/stories/${created.body.story.slug}/chapters/${root.slug}`;
        assert((await fetchWithTimeout(`${baseURL}${chapterPath}`)).ok, 'Published chapter page must render');
        expectStatus(await api('PUT', `/api/stories/${storyId}`, { status: 'draft' }), 200, 'withdraw story');
        const withdrawn = await fetchWithTimeout(`${baseURL}${chapterPath}`);
        assert(
            !(await withdrawn.text()).includes(revised),
            'Withdrawn chapter text must not survive in the public page cache',
        );
        expectStatus(await api('PUT', `/api/stories/${storyId}`, { status: 'published' }), 200, 'republish story');

        // The Mongo rate limiter (CI has no Redis) must block past the limit: 20/min here.
        let lastStatus = 0;
        for (let i = 0; i < 21; i += 1) {
            lastStatus = (await api('POST', '/api/client-errors', { message: `e2e rate-limit probe ${i}` })).status;
        }
        assert(lastStatus === 429, `21st request inside a minute returned ${lastStatus}, expected 429`);

        expectStatus(await api('DELETE', '/api/auth/me'), 200, 'DELETE /api/auth/me');
        expectStatus(await api('GET', '/api/auth/me'), 401, 'GET /api/auth/me after deletion');
        const scrubbed = await db.collection('users').findOne({ _id: userId });
        assert(
            !scrubbed.googleId && scrubbed.email.endsWith('@deleted.invalid'),
            'Deleted account still holds personal data',
        );
        const orphan = await api('GET', `/api/stories/${storyId}`);
        expectStatus(orphan, 200, 'GET /api/stories/:id after account deletion');
        assert(orphan.body?.story?.author?.username === null, 'A deleted author is still named on their story');
    } finally {
        await mongoose.disconnect();
    }
}

run().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
