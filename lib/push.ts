import { base64UrlToBytes, bytesToBase64Url, encodeUtf8, stringToBase64Url, toBufferSource } from '@/lib/auth/encoding';
import { getSiteUrl } from '@/lib/site';
import { log } from '@/lib/log';

/**
 * Web Push, the free browser-native kind: no vendor, no SDK, no account. The
 * server signs a short VAPID token (RFC 8292) and POSTs to the endpoint the
 * browser handed us; Google, Mozilla, Apple and Microsoft deliver it at no cost.
 *
 * Pushes carry NO payload. A payload has to be encrypted per subscription
 * (RFC 8291), which is the part that normally needs a library. Instead the
 * push is a bare wake-up, and the service worker (public/sw.js) fetches the
 * newest notification with the reader's own session. So notification text never
 * transits a push service, and a signed-out browser can never be shown it.
 */

// The server POSTs to a URL the client supplied, so the host must be one of the
// real push services. Anything else would be a request-forgery primitive.
const PUSH_HOST_SUFFIXES = [
    'fcm.googleapis.com',
    '.push.services.mozilla.com',
    '.notify.windows.com',
    '.push.apple.com',
];

export function isAllowedPushEndpoint(endpoint: unknown): endpoint is string {
    if (typeof endpoint !== 'string' || endpoint.length > 2048) return false;
    try {
        const url = new URL(endpoint);
        if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
        return PUSH_HOST_SUFFIXES.some((suffix) =>
            suffix.startsWith('.') ? url.hostname.endsWith(suffix) : url.hostname === suffix,
        );
    } catch {
        return false;
    }
}

export function getVapidPublicKey(): string | null {
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    return publicKey && process.env.VAPID_PRIVATE_KEY?.trim() ? publicKey : null;
}

/** `vapid t=<jwt>, k=<public key>` for one push service origin. */
export async function vapidAuthorization(audience: string, publicKey: string, privateKey: string): Promise<string> {
    // The public key is an uncompressed P-256 point: 0x04 | x (32) | y (32).
    const point = base64UrlToBytes(publicKey);
    if (point.length !== 65 || point[0] !== 4) {
        throw new Error('VAPID_PUBLIC_KEY must be an uncompressed P-256 public key (base64url).');
    }
    const key = await crypto.subtle.importKey(
        'jwk',
        {
            kty: 'EC',
            crv: 'P-256',
            d: privateKey,
            x: bytesToBase64Url(point.slice(1, 33)),
            y: bytesToBase64Url(point.slice(33, 65)),
        },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign'],
    );
    const unsigned = `${stringToBase64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${stringToBase64Url(
        JSON.stringify({
            aud: audience,
            exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
            // Push services contact this if the sender misbehaves; must be a URL or mailto.
            sub: getSiteUrl(),
        }),
    )}`;
    // WebCrypto already emits the raw r|s form that JWS wants (no DER unwrapping).
    const signature = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        toBufferSource(encodeUtf8(unsigned)),
    );
    return `vapid t=${unsigned}.${bytesToBase64Url(new Uint8Array(signature))}, k=${publicKey}`;
}

// ponytail: one fan-out sends at most this many pushes, all in parallel. Past
// that, the in-app notification still lands; move sending to a queue then.
const MAX_PUSHES_PER_CALL = 1000;

/**
 * Wake every browser these users subscribed. Never throws: a push is a nudge
 * on top of the stored notification, not the notification itself.
 */
export async function pushToUsers(userIds: unknown[]): Promise<void> {
    const publicKey = getVapidPublicKey();
    if (!publicKey || userIds.length === 0) return;

    try {
        const PushSubscription = (await import('@/lib/models/PushSubscription')).default;
        const filter: Record<string, unknown> = { user: { $in: userIds } };
        const subscriptions = await PushSubscription.find(filter).select('endpoint').limit(MAX_PUSHES_PER_CALL).lean();

        const privateKey = process.env.VAPID_PRIVATE_KEY!.trim();
        const authorizations = new Map<string, Promise<string>>();
        const gone: string[] = [];

        await Promise.allSettled(
            subscriptions.map(async ({ endpoint }) => {
                if (!isAllowedPushEndpoint(endpoint)) return;
                const audience = new URL(endpoint).origin;
                if (!authorizations.has(audience)) {
                    authorizations.set(audience, vapidAuthorization(audience, publicKey, privateKey));
                }
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        Authorization: await authorizations.get(audience)!,
                        // Hold it for a day if the device is offline, then drop it.
                        TTL: '86400',
                        'Content-Length': '0',
                    },
                    redirect: 'error',
                    signal: AbortSignal.timeout(5000),
                });
                // The browser unsubscribed or the subscription expired.
                if (response.status === 404 || response.status === 410) gone.push(endpoint);
            }),
        );

        if (gone.length > 0) {
            await PushSubscription.deleteMany({ endpoint: { $in: gone } });
        }
    } catch (error) {
        log.warn('push.send_failed', { error });
    }
}
