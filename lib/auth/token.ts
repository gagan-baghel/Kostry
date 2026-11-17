import {
    base64ToBytes,
    base64UrlToBytes,
    base64UrlToString,
    bytesToBase64Url,
    encodeUtf8,
    stringToBase64Url,
    toBufferSource,
} from '@/lib/auth/encoding';

export type AuthTokenPayload = {
    sub: string;
    iat: number;
    exp: number;
    /**
     * Session generation (User.tokenVersion) at the time this token was minted.
     * Optional so tokens issued before revocation existed still parse; they are
     * treated as generation 0, which the first logout bump invalidates.
     */
    v?: number;
};

const JWT_ALGORITHM = 'HS256';
const JWT_TYPE = 'JWT';

function getCrypto() {
    if (!globalThis.crypto?.subtle) {
        throw new Error('Web Crypto is unavailable in this runtime.');
    }
    return globalThis.crypto;
}

function parseKeyMaterial(value: string): Uint8Array {
    const trimmed = value.trim();
    if (!trimmed) {
        throw new Error('Secret must not be empty.');
    }

    const hexCandidate = trimmed.replace(/^0x/i, '');
    if (/^[0-9a-f]+$/i.test(hexCandidate) && hexCandidate.length % 2 === 0) {
        const bytes = new Uint8Array(hexCandidate.length / 2);
        for (let idx = 0; idx < hexCandidate.length; idx += 2) {
            bytes[idx / 2] = Number.parseInt(hexCandidate.slice(idx, idx + 2), 16);
        }
        return bytes;
    }

    return base64ToBytes(trimmed);
}

let cachedJwtSecret: string | null = null;

async function decryptSecret(encryptedSecret: string, encryptionKey: string): Promise<string> {
    const parts = encryptedSecret.split('.');
    if (parts.length !== 3) {
        throw new Error('JWT_SECRET_ENCRYPTED must use iv.ciphertext.tag base64url format.');
    }

    const [ivPart, ciphertextPart, tagPart] = parts;
    const iv = base64UrlToBytes(ivPart);
    const ciphertext = base64UrlToBytes(ciphertextPart);
    const tag = base64UrlToBytes(tagPart);
    const combined = new Uint8Array(ciphertext.length + tag.length);
    combined.set(ciphertext, 0);
    combined.set(tag, ciphertext.length);

    const key = await getCrypto().subtle.importKey(
        'raw',
        toBufferSource(parseKeyMaterial(encryptionKey)),
        'AES-GCM',
        false,
        ['decrypt'],
    );

    const decrypted = await getCrypto().subtle.decrypt(
        {
            name: 'AES-GCM',
            iv: toBufferSource(iv),
            tagLength: tag.length * 8,
        },
        key,
        toBufferSource(combined),
    );

    return new TextDecoder().decode(decrypted);
}

export async function getJwtSigningSecret(): Promise<string> {
    if (cachedJwtSecret) {
        return cachedJwtSecret;
    }

    const encryptedSecret = process.env.JWT_SECRET_ENCRYPTED?.trim();
    const encryptionKey = process.env.AUTH_ENCRYPTION_KEY?.trim();

    if (encryptedSecret) {
        if (!encryptionKey) {
            throw new Error('AUTH_ENCRYPTION_KEY is required when JWT_SECRET_ENCRYPTED is set.');
        }

        cachedJwtSecret = await decryptSecret(encryptedSecret, encryptionKey);
        if (!cachedJwtSecret.trim()) {
            throw new Error('Decrypted JWT secret is empty.');
        }
        return cachedJwtSecret;
    }

    const fallbackSecret = process.env.JWT_SECRET?.trim();
    if (!fallbackSecret) {
        throw new Error('Set JWT_SECRET_ENCRYPTED with AUTH_ENCRYPTION_KEY, or provide JWT_SECRET.');
    }

    cachedJwtSecret = fallbackSecret;
    return cachedJwtSecret;
}

async function importHmacKey(secret: string) {
    return getCrypto().subtle.importKey(
        'raw',
        toBufferSource(encodeUtf8(secret)),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign', 'verify'],
    );
}

export async function signAuthToken(payload: AuthTokenPayload): Promise<string> {
    const header = {
        alg: JWT_ALGORITHM,
        typ: JWT_TYPE,
    };

    const secret = await getJwtSigningSecret();
    const key = await importHmacKey(secret);
    const unsignedToken = `${stringToBase64Url(JSON.stringify(header))}.${stringToBase64Url(JSON.stringify(payload))}`;
    const signature = await getCrypto().subtle.sign('HMAC', key, toBufferSource(encodeUtf8(unsignedToken)));

    return `${unsignedToken}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export async function verifyAuthToken(token: string): Promise<AuthTokenPayload | null> {
    if (token.length > 4096) return null;
    const segments = token.split('.');
    if (segments.length !== 3 || segments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))) {
        return null;
    }

    const [encodedHeader, encodedPayload, encodedSignature] = segments;

    let header: Record<string, unknown>;
    let payload: AuthTokenPayload;
    try {
        header = JSON.parse(base64UrlToString(encodedHeader));
        payload = JSON.parse(base64UrlToString(encodedPayload)) as AuthTokenPayload;
    } catch {
        return null;
    }

    if (
        !header ||
        typeof header !== 'object' ||
        Array.isArray(header) ||
        header.alg !== JWT_ALGORITHM ||
        header.typ !== JWT_TYPE
    ) {
        return null;
    }

    if (
        !payload ||
        typeof payload !== 'object' ||
        Array.isArray(payload) ||
        typeof payload.sub !== 'string' ||
        !/^[a-f\d]{24}$/i.test(payload.sub) ||
        !Number.isSafeInteger(payload.iat) ||
        payload.iat < 0 ||
        !Number.isSafeInteger(payload.exp) ||
        payload.exp <= payload.iat ||
        (payload.v !== undefined && (!Number.isSafeInteger(payload.v) || payload.v < 0))
    ) {
        return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp <= now || payload.iat > now + 60) {
        return null;
    }

    const secret = await getJwtSigningSecret();
    const key = await importHmacKey(secret);
    const verified = await getCrypto().subtle.verify(
        'HMAC',
        key,
        toBufferSource(base64UrlToBytes(encodedSignature)),
        toBufferSource(encodeUtf8(`${encodedHeader}.${encodedPayload}`)),
    );

    return verified ? payload : null;
}
