const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function hasBuffer() {
    return typeof Buffer !== 'undefined';
}

export function encodeUtf8(value: string): Uint8Array {
    return textEncoder.encode(value);
}

export function decodeUtf8(value: ArrayBuffer | ArrayBufferView): string {
    return textDecoder.decode(value);
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const copy = Uint8Array.from(bytes);
    return copy.buffer;
}

export function toBufferSource(bytes: Uint8Array): ArrayBuffer {
    return toArrayBuffer(bytes);
}

export function bytesToBase64(bytes: Uint8Array): string {
    if (hasBuffer()) {
        return Buffer.from(bytes).toString('base64');
    }

    let binary = '';
    const chunkSize = 0x8000;
    for (let idx = 0; idx < bytes.length; idx += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(idx, idx + chunkSize));
    }
    return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
    if (hasBuffer()) {
        return new Uint8Array(Buffer.from(value, 'base64'));
    }

    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let idx = 0; idx < binary.length; idx += 1) {
        bytes[idx] = binary.charCodeAt(idx);
    }
    return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
    return bytesToBase64(bytes)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
}

export function base64UrlToBytes(value: string): Uint8Array {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4 || 4)) % 4);
    return base64ToBytes(padded);
}

export function stringToBase64Url(value: string): string {
    return bytesToBase64Url(encodeUtf8(value));
}

export function base64UrlToString(value: string): string {
    return decodeUtf8(base64UrlToBytes(value));
}
