// Prints a VAPID key pair for web push. Run once, paste both lines into your
// environment (Vercel project settings and .env), and never rotate casually:
// existing browser subscriptions are bound to the public key.
//   node scripts/generate-vapid-keys.mjs
import { webcrypto as crypto } from 'node:crypto';
import { Buffer } from 'node:buffer';
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
]);
const raw = Buffer.from(await crypto.subtle.exportKey('raw', publicKey));
const jwk = await crypto.subtle.exportKey('jwk', privateKey);
console.log(`VAPID_PUBLIC_KEY=${raw.toString('base64url')}`);
console.log(`VAPID_PRIVATE_KEY=${jwk.d}`);
