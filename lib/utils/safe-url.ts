const PLACEHOLDER_ORIGIN = 'https://kostry.invalid';
// Control characters and whitespace are stripped or reinterpreted by URL parsers in ways that differ between them.
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\s\\]/;

/**
 * `value` if it is a path on this site, otherwise `fallback`.
 *
 * For post-login `?next=` redirects. "Starts with / but not //" is not enough:
 * browsers read `/\evil.com` as `//evil.com`, so backslashes, whitespace and
 * control characters are refused, and the result must resolve to our own origin.
 */
export function safeRedirectPath(value: unknown, fallback = '/'): string {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || UNSAFE_CHARS.test(value)) {
        return fallback;
    }
    try {
        const url = new URL(value, PLACEHOLDER_ORIGIN);
        if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;
        return `${url.pathname}${url.search}${url.hash}`;
    } catch {
        return fallback;
    }
}

/** `value` as an absolute http(s) URL, or null. Rendering anything else as an href would allow `javascript:` links. */
export function safeExternalUrl(value: unknown): string | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
        return null;
    }
}
