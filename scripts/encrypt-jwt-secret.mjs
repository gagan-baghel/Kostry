import { Buffer } from 'node:buffer';
import { webcrypto } from 'node:crypto';
import { TextEncoder } from 'node:util';

const cryptoRef = webcrypto;
const textEncoder = new TextEncoder();

function bytesToBase64(bytes) {
    return Buffer.from(bytes).toString('base64');
}

function bytesToBase64Url(bytes) {
    return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function parseKeyMaterial(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        throw new Error('Key material must not be empty.');
    }

    const hexCandidate = trimmed.replace(/^0x/i, '');
    if (/^[0-9a-f]+$/i.test(hexCandidate) && hexCandidate.length % 2 === 0) {
        return Buffer.from(hexCandidate, 'hex');
    }

    return Buffer.from(trimmed, 'base64');
}

async function main() {
    const providedSecret = process.argv[2]?.trim();
    const providedKey = process.argv[3]?.trim();

    const jwtSecret = providedSecret || bytesToBase64(cryptoRef.getRandomValues(new Uint8Array(32)));
    const encryptionKeyBytes = providedKey
        ? parseKeyMaterial(providedKey)
        : cryptoRef.getRandomValues(new Uint8Array(32));

    const key = await cryptoRef.subtle.importKey('raw', encryptionKeyBytes, 'AES-GCM', false, ['encrypt']);

    const iv = cryptoRef.getRandomValues(new Uint8Array(12));
    const encrypted = new Uint8Array(
        await cryptoRef.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv,
                tagLength: 128,
            },
            key,
            textEncoder.encode(jwtSecret),
        ),
    );

    const ciphertext = encrypted.slice(0, encrypted.length - 16);
    const tag = encrypted.slice(encrypted.length - 16);

    process.stdout.write(
        [
            'Add these to your environment:',
            `AUTH_ENCRYPTION_KEY=${bytesToBase64(encryptionKeyBytes)}`,
            `JWT_SECRET_ENCRYPTED=${bytesToBase64Url(iv)}.${bytesToBase64Url(ciphertext)}.${bytesToBase64Url(tag)}`,
            `JWT_SECRET_PLAINTEXT_REFERENCE=${jwtSecret}`,
            '',
            'Keep JWT_SECRET_PLAINTEXT_REFERENCE private. It is printed only so you can rotate or verify the encrypted value.',
        ].join('\n'),
    );
}

main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
});
