import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, errorMessage, isAbortError } from '@/lib/client/api';
import { readViewCache, writeViewCache } from '@/lib/client/view-cache';

/** A fresh Response per call: a body can only be read once. */
const respond = (status: number, body: unknown) =>
    vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async () => new Response(body === null ? null : JSON.stringify(body), { status }));

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('apiFetch', () => {
    it('sends JSON and returns the parsed body', async () => {
        const spy = respond(200, { ok: true });
        expect(await apiFetch('/api/x', { method: 'POST', json: { a: 1 } })).toEqual({ ok: true });
        const init = spy.mock.calls[0][1]!;
        expect(init.body).toBe('{"a":1}');
        expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    });

    it('throws ApiError with the server message and status', async () => {
        respond(409, { error: 'Title taken' });
        await expect(apiFetch('/api/x')).rejects.toMatchObject({
            name: 'ApiError',
            message: 'Title taken',
            status: 409,
        });
    });

    it('turns a timeout into a 408 ApiError', async () => {
        vi.useFakeTimers();
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            (_url, init) =>
                new Promise((_resolve, reject) => {
                    init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
                }),
        );
        const pending = apiFetch('/api/slow', { timeoutMs: 50 });
        const assertion = expect(pending).rejects.toMatchObject({ status: 408 });
        await vi.advanceTimersByTimeAsync(60);
        await assertion;
    });

    it('times out a response whose body stalls after the headers', async () => {
        vi.useFakeTimers();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
            const body = new ReadableStream({
                start(controller) {
                    init!.signal!.addEventListener('abort', () =>
                        controller.error(new DOMException('aborted', 'AbortError')),
                    );
                },
            });
            return new Response(body, { status: 200 });
        });
        const pending = apiFetch('/api/stall', { timeoutMs: 50 });
        const assertion = expect(pending).rejects.toMatchObject({ status: 408 });
        await vi.advanceTimersByTimeAsync(60);
        await assertion;
    });

    it('rethrows the caller abort untouched', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            (_url, init) =>
                new Promise((_resolve, reject) => {
                    init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
                }),
        );
        const controller = new AbortController();
        const pending = apiFetch('/api/x', { signal: controller.signal });
        controller.abort();
        const error = await pending.catch((e) => e);
        expect(isAbortError(error)).toBe(true);
    });
});

describe('view cache invalidation', () => {
    it('clears restored lists after a content write, but not after a like or a read', async () => {
        respond(200, { ok: true });
        writeViewCache('feed', [1]);
        await apiFetch('/api/likes', { method: 'POST', json: {} });
        await apiFetch('/api/stories?limit=1');
        expect(readViewCache('feed', 60_000)).toEqual([1]);
        await apiFetch('/api/stories', { method: 'POST', json: {} });
        expect(readViewCache('feed', 60_000)).toBeUndefined();
    });
});

describe('errorMessage', () => {
    it('prefers the error message and falls back otherwise', () => {
        expect(errorMessage(new ApiError('Nope', 400), 'fallback')).toBe('Nope');
        expect(errorMessage('weird', 'fallback')).toBe('fallback');
    });
});
