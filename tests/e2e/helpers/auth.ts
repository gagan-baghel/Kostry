import type { APIRequestContext } from '@playwright/test';

const COOKIE_NAME = 'kostry_session';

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
    const username = `e2e-${runId}-${suffix}`;
    const email = `${username}@test.kostry.invalid`;
    const displayName = `E2E ${suffix}`;

    const res = await request.post('/api/test/setup', {
        headers: { 'x-e2e-secret': testSecret() },
        data: { action: 'create-user', username, email, displayName, role, runId },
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
    await request.post('/api/test/setup', {
        headers: { 'x-e2e-secret': testSecret() },
        data: { action: 'cleanup', runId },
    });
}

export function authHeaders(user: TestUser) {
    return { Cookie: user.cookie };
}
