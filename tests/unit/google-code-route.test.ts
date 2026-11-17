import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ enabled: true, verifyCode: vi.fn(), verifyCredential: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ rateLimitGuard: vi.fn(async () => null) }));
vi.mock('@/lib/auth/google', () => ({
    isGoogleSwipeEnabled: () => mocks.enabled,
    verifyGoogleAuthorizationCode: mocks.verifyCode,
    verifyGoogleCredential: mocks.verifyCredential,
    ensureUniqueUsername: vi.fn(),
}));
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
import { POST } from '@/app/api/auth/google/route';

beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled = true;
    mocks.verifyCode.mockResolvedValue({ emailVerified: false });
    mocks.verifyCredential.mockResolvedValue({ emailVerified: false });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const request = (body: unknown, headers: Record<string, string> = {}) =>
    new NextRequest('https://www.kostry.in/api/auth/google', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
    });
const validHeaders = { origin: 'https://www.kostry.in', 'x-requested-with': 'XmlHttpRequest' };

describe('authorization-code login request security', () => {
    it('requires both the origin and custom popup header before exchange', async () => {
        expect((await POST(request({ code: 'code' }))).status).toBe(403);
        expect((await POST(request({ code: 'code' }, { origin: validHeaders.origin }))).status).toBe(403);
        expect(
            (await POST(request({ code: 'code' }, { ...validHeaders, origin: 'https://attacker.invalid' }))).status,
        ).toBe(403);
        expect(mocks.verifyCode).not.toHaveBeenCalled();
    });
    it('keeps the new flow disabled unless configured', async () => {
        mocks.enabled = false;
        expect((await POST(request({ code: 'code' }, validHeaders))).status).toBe(503);
        expect(mocks.verifyCode).not.toHaveBeenCalled();
    });
    it('rejects ambiguous and oversized credentials', async () => {
        expect((await POST(request({ code: 'code', credential: 'token' }, validHeaders))).status).toBe(400);
        expect((await POST(request({ code: 'x'.repeat(4097) }, validHeaders))).status).toBe(400);
        expect(mocks.verifyCode).not.toHaveBeenCalled();
    });
    it('exchanges against the verified origin and requires verified email', async () => {
        expect((await POST(request({ code: 'code' }, validHeaders))).status).toBe(403);
        expect(mocks.verifyCode).toHaveBeenCalledWith('code', validHeaders.origin);
    });
    it('rejects expired or invalid codes as authentication failures', async () => {
        mocks.verifyCode.mockRejectedValue(new Error('expired'));
        expect((await POST(request({ code: 'code' }, validHeaders))).status).toBe(401);
    });
    it('preserves the existing credential flow when swipe is disabled', async () => {
        mocks.enabled = false;
        await POST(request({ credential: 'existing-id-token' }));
        expect(mocks.verifyCredential).toHaveBeenCalledWith('existing-id-token');
        expect(mocks.verifyCode).not.toHaveBeenCalled();
    });
});
