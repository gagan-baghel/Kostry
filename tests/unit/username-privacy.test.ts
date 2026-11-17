import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
    findOne: vi.fn(),
    create: vi.fn(),
    ensureUniqueUsername: vi.fn(),
    verifyCredential: vi.fn(),
    authUser: null as null | { _id: string },
}));
vi.mock('@/lib/rate-limit', () => ({ rateLimitGuard: vi.fn(async () => null) }));
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/middleware/auth', () => ({ getAuthUser: vi.fn(async () => mocks.authUser) }));
vi.mock('@/lib/models/User', () => ({ default: { findOne: mocks.findOne, create: mocks.create } }));
vi.mock('@/lib/auth/google', () => ({
    isGoogleSwipeEnabled: () => false,
    verifyGoogleAuthorizationCode: vi.fn(),
    verifyGoogleCredential: mocks.verifyCredential,
    ensureUniqueUsername: mocks.ensureUniqueUsername,
}));

import { POST as login } from '@/app/api/auth/google/route';
import { GET as checkUsername } from '@/app/api/users/username-check/route';

const lean = (value: unknown) => ({ select: () => ({ lean: async () => value }) });

beforeEach(() => {
    vi.clearAllMocks();
    mocks.authUser = null;
    process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';
});

describe('new account username', () => {
    it('comes from the display name, never the email', async () => {
        mocks.verifyCredential.mockResolvedValue({
            googleId: 'g1',
            email: 'private.address@gmail.com',
            emailVerified: true,
            displayName: 'Jane Doe',
        });
        mocks.findOne.mockResolvedValue(null);
        mocks.ensureUniqueUsername.mockResolvedValue('jane_doe');
        mocks.create.mockImplementation(async (doc: Record<string, unknown>) => ({
            ...doc,
            _id: '0'.repeat(24),
            tokenVersion: 0,
        }));

        const response = await login(
            new NextRequest('https://www.kostry.in/api/auth/google', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ credential: 'id-token' }),
            }),
        );

        expect(response.status).toBe(200);
        expect(mocks.ensureUniqueUsername).toHaveBeenCalledWith('Jane Doe');
        expect(JSON.stringify(mocks.ensureUniqueUsername.mock.calls)).not.toContain('private');
    });
});

describe('GET /api/users/username-check', () => {
    const check = (name: string) =>
        checkUsername(new NextRequest(`https://www.kostry.in/api/users/username-check?username=${name}`));

    it('suggests a free name, not other members’ taken ones', async () => {
        mocks.findOne.mockReturnValue(lean({ _id: 'someone-else' }));
        mocks.ensureUniqueUsername.mockResolvedValue('alice1');
        expect(await (await check('Alice')).json()).toEqual({ available: false, suggestions: ['alice1'] });
    });

    it('reports a free name, and the caller’s own name, as available', async () => {
        mocks.findOne.mockReturnValue(lean(null));
        expect(await (await check('newname')).json()).toEqual({ available: true, suggestions: [] });

        mocks.authUser = { _id: 'me' };
        mocks.findOne.mockReturnValue(lean({ _id: 'me' }));
        expect((await (await check('myname')).json()).available).toBe(true);
        expect(mocks.ensureUniqueUsername).not.toHaveBeenCalled();
    });
});
