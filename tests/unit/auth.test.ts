import { describe, expect, it, beforeEach } from 'vitest';
import { createSessionToken, readSessionToken } from '@/lib/auth/session';
import { signAuthToken } from '@/lib/auth/token';

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('auth primitives', () => {
    beforeEach(() => {
        process.env.JWT_SECRET = 'unit-test-jwt-secret';
        delete process.env.JWT_SECRET_ENCRYPTED;
        delete process.env.AUTH_ENCRYPTION_KEY;
    });

    it('creates and validates session tokens', async () => {
        const token = await createSessionToken('507f1f77bcf86cd799439011');
        const payload = await readSessionToken(token);

        expect(payload).not.toBeNull();
        expect(payload?.sub).toBe('507f1f77bcf86cd799439011');
        expect(payload?.exp).toBeGreaterThan(payload?.iat || 0);
    });

    it.each([null, [], true, 'header'])('rejects malformed header %j without throwing', async (header) => {
        await expect(readSessionToken(`${encode(header)}.${encode(null)}.AAAA`)).resolves.toBeNull();
    });

    it.each([null, [], true, 'payload'])('rejects malformed payload %j without throwing', async (payload) => {
        await expect(
            readSessionToken(`${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.AAAA`),
        ).resolves.toBeNull();
    });

    it('rejects invalid subjects and fractional generations even when signed', async () => {
        const now = Math.floor(Date.now() / 1000);
        for (const payload of [
            { sub: 'not-an-object-id', iat: now, exp: now + 60 },
            { sub: '507f1f77bcf86cd799439011', iat: now, exp: now + 60, v: -1 },
            { sub: '507f1f77bcf86cd799439011', iat: now, exp: now + 60, v: 0.5 },
            { sub: '507f1f77bcf86cd799439011', iat: now + 120, exp: now + 180 },
        ]) {
            await expect(readSessionToken(await signAuthToken(payload))).resolves.toBeNull();
        }
    });

    it('rejects invalid signature encoding', async () => {
        const token = await createSessionToken('507f1f77bcf86cd799439011');
        await expect(readSessionToken(`${token.split('.').slice(0, 2).join('.')}.%%%`)).resolves.toBeNull();
    });
});
