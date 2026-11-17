/**
 * Browser calls to our own API. Every request gets a timeout, can be cancelled
 * with the caller's AbortSignal, and fails with an `ApiError` carrying the
 * server's `{ error }` message and HTTP status, so components never parse
 * error bodies or type `catch (err: any)` themselves.
 */

import { clearViewCache } from '@/lib/client/view-cache';

/** Long enough for a cold serverless start plus a transaction; short enough that a hung request surfaces. */
const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export interface ApiRequest extends Omit<RequestInit, 'body'> {
    /** Sent as a JSON body with the matching Content-Type. */
    json?: unknown;
    body?: BodyInit | null;
    timeoutMs?: number;
}

/** True when the caller cancelled the request (unmount, newer search): not an error to show. */
export function isAbortError(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'AbortError';
}

/** A message safe to show the user, falling back when the error carries none. */
export function errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * A signal that aborts on the caller's signal or after `ms`. Built by hand
 * rather than with AbortSignal.timeout/any, which iOS Safari before 17.4 lacks.
 */
function withTimeout(signal: AbortSignal | null | undefined, ms: number) {
    const controller = new AbortController();
    const timeout = { aborted: false };
    const timer = setTimeout(() => {
        timeout.aborted = true;
        controller.abort();
    }, ms);
    const onAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    return {
        timeout,
        combined: controller.signal,
        clear: () => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
        },
    };
}

/**
 * Writes after which a restored list could show stale content (a new story, an
 * edit, a delete, a follow, dismissing a feed card). Likes, bookmarks, reads and
 * votes are left out: lists refresh those flags themselves, and clearing on every
 * like would make the feed refetch and reshuffle on the next visit.
 */
const FLAG_ONLY_WRITES = /^\/api\/(likes|bookmarks|reads|comments\/vote|client-errors)(\/|\?|$)/;

function isContentWrite(url: string, method: string | undefined): boolean {
    const verb = (method ?? 'GET').toUpperCase();
    return verb !== 'GET' && verb !== 'HEAD' && !FLAG_ONLY_WRITES.test(url);
}

async function readBody(response: Response): Promise<unknown> {
    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

/**
 * Fetches `url` and returns its parsed JSON. Throws `ApiError` for non-2xx
 * responses and timeouts; rethrows the caller's own abort untouched.
 */
export async function apiFetch<T = unknown>(url: string, options: ApiRequest = {}): Promise<T> {
    const { json, timeoutMs = DEFAULT_TIMEOUT_MS, signal, headers, ...init } = options;
    const { timeout, combined, clear } = withTimeout(signal, timeoutMs);

    try {
        return await send<T>(url, init, json, headers, combined, timeout, signal);
    } finally {
        // Held until the body is read, so a stalled body still times out and a caller abort still cancels it.
        clear();
    }
}

async function send<T>(
    url: string,
    init: Omit<ApiRequest, 'json' | 'timeoutMs' | 'signal' | 'headers'>,
    json: unknown,
    headers: HeadersInit | undefined,
    combined: AbortSignal,
    timeout: { aborted: boolean },
    signal: AbortSignal | null | undefined,
): Promise<T> {
    const timedOut = () => new ApiError('The request took too long. Please try again.', 408);
    let response: Response;
    try {
        response = await fetch(url, {
            credentials: 'include',
            ...init,
            headers: json === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
            body: json === undefined ? init.body : JSON.stringify(json),
            signal: combined,
        });
    } catch (error) {
        if (timeout.aborted && !signal?.aborted) throw timedOut();
        if (isAbortError(error)) throw error;
        throw new ApiError('Network error. Check your connection and try again.', 0);
    }

    let data: unknown;
    try {
        data = await readBody(response);
    } catch (error) {
        if (timeout.aborted && !signal?.aborted) throw timedOut();
        throw error;
    }
    if (!response.ok) {
        const message =
            data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
                ? (data as { error: string }).error
                : `Request failed (${response.status})`;
        throw new ApiError(message, response.status);
    }
    if (isContentWrite(url, init.method)) clearViewCache();
    return data as T;
}
