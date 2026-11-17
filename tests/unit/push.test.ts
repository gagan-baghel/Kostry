import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint, vapidAuthorization } from '@/lib/push';

describe('isAllowedPushEndpoint', () => {
    it('accepts the real push services', () => {
        expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
        expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
        expect(isAllowedPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    });

    // The server POSTs to this URL, so anything else is request forgery.
    it('refuses everything else', () => {
        for (const endpoint of [
            'http://fcm.googleapis.com/fcm/send/abc',
            'https://localhost/x',
            'https://169.254.169.254/latest/meta-data',
            'https://fcm.googleapis.com.evil.example/x',
            'https://evilpush.apple.com/x',
            'https://user@fcm.googleapis.com/x',
            'https://fcm.googleapis.com:8443/x',
            'not a url',
            42,
            null,
        ]) {
            expect(isAllowedPushEndpoint(endpoint)).toBe(false);
        }
    });
});

describe('vapidAuthorization', () => {
    it('signs a token the public key verifies, addressed to the push service', async () => {
        const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
        const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
        const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!;

        const header = await vapidAuthorization('https://fcm.googleapis.com', publicKey, privateKey);
        const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=(.+)$/.exec(header);
        expect(match).not.toBeNull();
        const [, head, claims, signature, key] = match!;
        expect(key).toBe(publicKey);

        const payload = JSON.parse(Buffer.from(claims, 'base64url').toString());
        expect(payload.aud).toBe('https://fcm.googleapis.com');
        expect(payload.sub).toMatch(/^https?:\/\//);
        // Push services reject tokens valid for more than 24 hours.
        expect(payload.exp - Date.now() / 1000).toBeLessThanOrEqual(24 * 60 * 60);

        const verified = await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            pair.publicKey,
            Buffer.from(signature, 'base64url'),
            new TextEncoder().encode(`${head}.${claims}`),
        );
        expect(verified).toBe(true);
    });
});
