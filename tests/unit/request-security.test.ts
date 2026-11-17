import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { mutationGuard } from '@/lib/api/request-security';

function request(headers: Record<string, string>, method = 'POST') {
    return new NextRequest('https://www.kostry.in/api/auth/google', { method, headers });
}

describe('mutation request security', () => {
    it('accepts same-origin JSON', () => {
        expect(
            mutationGuard(request({ origin: 'https://www.kostry.in', 'content-type': 'application/json' }), true),
        ).toBeNull();
    });

    it('rejects cross-origin requests even when they are same-site', () => {
        expect(
            mutationGuard(request({ origin: 'https://untrusted.kostry.in', 'sec-fetch-site': 'same-site' }))?.status,
        ).toBe(403);
    });

    it('rejects cross-site requests without Origin', () => {
        expect(mutationGuard(request({ 'sec-fetch-site': 'cross-site' }))?.status).toBe(403);
    });

    it('does not accept a text/plain login payload', () => {
        expect(
            mutationGuard(request({ origin: 'https://www.kostry.in', 'content-type': 'text/plain' }), true)?.status,
        ).toBe(415);
    });

    it('allows non-browser JSON clients without browser origin headers', () => {
        expect(mutationGuard(request({ 'content-type': 'application/json; charset=utf-8' }), true)).toBeNull();
    });

    it('does not interfere with reads', () => {
        expect(mutationGuard(request({ origin: 'https://other.test' }, 'GET'))).toBeNull();
    });
});
