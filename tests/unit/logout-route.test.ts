import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ update: vi.fn(), session: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/models/User', () => ({ default: { updateOne: mocks.update } }));
vi.mock('@/lib/auth/session', () => ({
    readSessionToken: mocks.session,
    getSessionCookie: () => 'token',
    clearAuthCookie: (response: import('next/server').NextResponse) =>
        response.cookies.set('kostry_session', '', { maxAge: 0 }),
}));
import { POST } from '@/app/api/auth/logout/route';

beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockResolvedValue({ modifiedCount: 1 });
});
const request = () => new NextRequest('https://www.kostry.in/api/auth/logout', { method: 'POST' });

describe('logout revocation', () => {
    it('uses compare-and-swap so revoked tokens cannot revoke newer sessions', async () => {
        mocks.session.mockResolvedValue({ sub: 'user', v: 3 });
        expect((await POST(request())).status).toBe(200);
        expect(mocks.update).toHaveBeenCalledWith({ _id: 'user', tokenVersion: 3 }, { $inc: { tokenVersion: 1 } });
    });
    it('handles legacy generation-zero records atomically', async () => {
        mocks.session.mockResolvedValue({ sub: 'user' });
        await POST(request());
        expect(mocks.update.mock.calls[0][0].$or).toEqual([{ tokenVersion: 0 }, { tokenVersion: { $exists: false } }]);
    });
    it('does not claim success or clear the cookie if revocation fails', async () => {
        mocks.session.mockResolvedValue({ sub: 'user', v: 1 });
        mocks.update.mockRejectedValue(new Error('database unavailable'));
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const response = await POST(request());
        expect(response.status).toBe(503);
        expect(response.headers.get('set-cookie')).toBeNull();
        log.mockRestore();
    });
});
