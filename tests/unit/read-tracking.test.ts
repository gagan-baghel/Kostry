import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const effects = vi.hoisted(() => [] as Array<() => void | (() => void)>);
vi.mock('react', () => ({
    useEffect: (effect: () => void | (() => void)) => effects.push(effect),
    useEffectEvent: <T extends (...args: never[]) => unknown>(callback: T) => callback,
}));

import { useReadTracking } from '@/hooks/useReadTracking';

beforeEach(() => {
    effects.length = 0;
    vi.useFakeTimers();
    const values = new Map<string, string>();
    vi.stubGlobal('window', {
        sessionStorage: {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => values.set(key, value),
            removeItem: (key: string) => values.delete(key),
        },
    });
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ reads: 1 })),
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('read tracking lifecycle', () => {
    it('survives the StrictMode setup-cleanup-setup sequence', async () => {
        useReadTracking('chapter', 'chapter-id');
        const cleanup = effects[0]();
        if (cleanup) cleanup();
        effects[0]();
        await vi.advanceTimersByTimeAsync(100);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('does not mark a canceled navigation as read', () => {
        useReadTracking('chapter', 'chapter-id');
        const cleanup = effects[0]();
        if (cleanup) cleanup();
        expect(window.sessionStorage.getItem('read:chapter:chapter-id')).toBeNull();
    });

    it('continues when browser storage is blocked', async () => {
        vi.stubGlobal('window', {
            sessionStorage: {
                getItem() {
                    throw new Error('blocked');
                },
                setItem() {
                    throw new Error('blocked');
                },
                removeItem() {
                    throw new Error('blocked');
                },
            },
        });
        useReadTracking('story', 'story-id');
        effects[0]();
        await vi.advanceTimersByTimeAsync(100);
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
