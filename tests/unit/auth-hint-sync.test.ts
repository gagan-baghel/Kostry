import { beforeAll, describe, expect, it } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { createSessionToken, readSessionState, syncAuthHint } from '@/lib/auth/session';

const hintOf = (response: NextResponse) => response.cookies.get('kostry_signed_in');
const sessionOf = (response: NextResponse) => response.cookies.get('kostry_session');

function request(cookies: Record<string, string>) {
    const header = Object.entries(cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join('; ');
    return new NextRequest('https://www.kostry.in/', { headers: header ? { cookie: header } : {} });
}

async function sync(cookies: Record<string, string>) {
    const req = request(cookies);
    const res = NextResponse.next();
    syncAuthHint(req, res, await readSessionState(req));
    return res;
}

let token: string;
beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';
    token = await createSessionToken('665f1c2b9b1e8a3d4c5e6f70', 0);
});

describe('syncAuthHint', () => {
    it('adds the hint when a valid session has none (the first-paint flash)', async () => {
        expect(hintOf(await sync({ kostry_session: token }))?.value).toBe('1');
    });
    it('writes nothing when the hint already matches', async () => {
        const res = await sync({ kostry_session: token, kostry_signed_in: '1' });
        expect(hintOf(res)).toBeUndefined();
        expect(sessionOf(res)).toBeUndefined();
        expect(hintOf(await sync({}))).toBeUndefined();
    });
    it('removes a leftover hint when there is no session', async () => {
        const hint = hintOf(await sync({ kostry_signed_in: '1' }));
        expect(hint?.value).toBe('');
        expect(hint?.maxAge).toBe(0);
    });
    it('clears an expired or forged session together with its hint', async () => {
        const res = await sync({ kostry_session: `${token}x`, kostry_signed_in: '1' });
        expect(sessionOf(res)?.maxAge).toBe(0);
        expect(hintOf(res)?.maxAge).toBe(0);
    });
    it('changes nothing when the session cannot be checked', async () => {
        const req = request({ kostry_session: token });
        const res = NextResponse.next();
        syncAuthHint(req, res, 'unknown');
        expect(hintOf(res)).toBeUndefined();
    });
});
