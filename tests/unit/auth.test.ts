import { describe, expect, it, beforeEach } from 'vitest';
import { createSessionToken, readSessionToken } from '@/lib/auth/session';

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
});
