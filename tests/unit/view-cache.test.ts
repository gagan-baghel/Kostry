import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearViewCache, readViewCache, writeViewCache } from '@/lib/client/view-cache';

afterEach(() => {
    vi.useRealTimers();
    clearViewCache();
});

describe('view cache', () => {
    it('returns fresh snapshots and drops stale ones', () => {
        vi.useFakeTimers();
        writeViewCache('feed', [1, 2]);
        expect(readViewCache('feed', 1000)).toEqual([1, 2]);
        vi.advanceTimersByTime(1001);
        expect(readViewCache('feed', 1000)).toBeUndefined();
    });
    it('clears everything at once', () => {
        writeViewCache('a', 1);
        clearViewCache();
        expect(readViewCache('a', 1000)).toBeUndefined();
    });
});
