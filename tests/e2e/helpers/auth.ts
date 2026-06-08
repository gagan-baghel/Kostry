import type { APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const COOKIE_NAME = 'kostry_session';

/**
 * Compress a spec's descriptive runId (e.g. "security-1780876216417") into a
 * short, stable, alphanumeric token. The User model caps usernames at 30 chars,
 * so we cannot embed the full runId + suffix. This token is derived
 * deterministically from runId so that cleanup can match every user a run
 * created via the shared `e2e-<token>-` prefix.
 */
export function runToken(runId: string): string {
    let hash = 2166136261;
    for (let i = 0; i < runId.length; i += 1) {
        hash ^= runId.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36).slice(0, 8);
}

export function testSecret(): string {
    const s = process.env.E2E_TEST_SECRET;
    if (!s) throw new Error('E2E_TEST_SECRET env var is required for authenticated E2E tests');
    return s;
}

export interface TestUser {
    userId: string;
    sessionToken: string;
    username: string;
    email: string;
    displayName: string;
    cookie: string;
}

export async function createTestUser(
    request: APIRequestContext,
    opts: {
        runId: string;
        suffix: string;
        role?: string;
    }
): Promise<TestUser> {
    const { runId, suffix, role = 'writer' } = opts;
    // Username must stay within the User model's 30-char limit while remaining
    // unique under fully-parallel workers. Shape: e2e-<runToken>-<random> (≤23).
    const unique = randomUUID().replace(/-/g, '').slice(0, 10);
    const username = `e2e-${runToken(runId)}-${unique}`;
    const email = `${username}@test.kostry.invalid`;
    const displayName = `E2E ${suffix}`.slice(0, 50);

    const res = await request.post('/api/test/setup', {
        headers: { 'x-e2e-secret': testSecret() },
        data: { action: 'create-user', username, email, displayName, role, runId: runToken(runId) },
    });

    if (!res.ok()) {
        const body = await res.text();
        throw new Error(`createTestUser failed ${res.status()}: ${body}`);
    }

    const { userId, sessionToken } = await res.json();
    return {
        userId,
        sessionToken,
        username,
        email,
        displayName,
        cookie: `${COOKIE_NAME}=${sessionToken}`,
    };
}

export async function cleanupTestRun(request: APIRequestContext, runId: string) {
    // Must use the same compact token the usernames were built from so the
    // server-side `^e2e-<token>-` prefix match deletes this run's users.
    await request.post('/api/test/setup', {
        headers: { 'x-e2e-secret': testSecret() },
        data: { action: 'cleanup', runId: runToken(runId) },
    });
}

export function authHeaders(user: TestUser) {
    return { Cookie: user.cookie };
}

/**
 * Cookie descriptor for programmatic browser login via
 * `context.addCookies([sessionCookie(user, baseURL)])`. Google is the only
 * login provider, so UI tests authenticate by injecting the session cookie
 * rather than driving the OAuth flow.
 */
export function sessionCookie(user: TestUser, baseURL: string) {
    return {
        name: COOKIE_NAME,
        value: user.sessionToken,
        url: baseURL,
    };
}
