import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * Drives the real runInTransaction through a fake mongoose session that
 * implements the bits of the driver contract the helper leans on:
 * `withTransaction` runs the callback and returns its value, and the session is
 * always ended. This pins the retry policy — which failures re-run the body and
 * which are final — without needing a replica set.
 */

type SessionLog = { started: number; ended: number };
const log: SessionLog = { started: 0, ended: 0 };

function makeSession() {
    log.started += 1;
    return {
        withTransaction: async <T>(fn: () => Promise<T>) => fn(),
        endSession: async () => {
            log.ended += 1;
        },
    };
}

vi.mock('mongoose', () => ({
    default: { startSession: async () => makeSession() },
}));

import { HttpError, runInTransaction } from '@/lib/api/transaction';

function duplicateKeyError() {
    return Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
}

beforeEach(() => {
    log.started = 0;
    log.ended = 0;
});

describe('runInTransaction', () => {
    it('returns the callback result and ends the session', async () => {
        const result = await runInTransaction(async () => 'created');

        expect(result).toBe('created');
        expect(log.started).toBe(1);
        expect(log.ended).toBe(1);
    });

    it('re-runs the body when another writer won the key, then succeeds', async () => {
        const attempt = vi.fn().mockRejectedValueOnce(duplicateKeyError()).mockResolvedValueOnce('created on retry');

        await expect(runInTransaction(attempt)).resolves.toBe('created on retry');
        expect(attempt).toHaveBeenCalledTimes(2);
        // A fresh session per attempt, and every one of them closed.
        expect(log.started).toBe(2);
        expect(log.ended).toBe(2);
    });

    it('gives up after three duplicate-key collisions rather than looping', async () => {
        const attempt = vi.fn().mockRejectedValue(duplicateKeyError());

        await expect(runInTransaction(attempt)).rejects.toMatchObject({ code: 11000 });
        expect(attempt).toHaveBeenCalledTimes(3);
        expect(log.ended).toBe(3);
    });

    it('never retries a guard failure — a 403 is an answer, not a race', async () => {
        const attempt = vi.fn().mockRejectedValue(new HttpError(403, 'Not authorized'));

        await expect(runInTransaction(attempt)).rejects.toBeInstanceOf(HttpError);
        expect(attempt).toHaveBeenCalledTimes(1);
        expect(log.ended).toBe(1);
    });

    it('does not retry an unrelated failure', async () => {
        const attempt = vi.fn().mockRejectedValue(new Error('boom'));

        await expect(runInTransaction(attempt)).rejects.toThrow('boom');
        expect(attempt).toHaveBeenCalledTimes(1);
        expect(log.ended).toBe(1);
    });

    it('ends the session even when the body throws', async () => {
        await expect(
            runInTransaction(async () => {
                throw new Error('boom');
            }),
        ).rejects.toThrow('boom');

        expect(log.started).toBe(log.ended);
    });
});
