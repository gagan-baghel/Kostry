/**
 * In-memory snapshots of what a list last showed, so navigating away and back
 * restores it as it was instead of remounting into a skeleton and refetching.
 *
 * Lives for the tab's lifetime (a full reload starts fresh). Keys must include
 * the viewer, and `clearViewCache()` runs on sign-out and after the viewer
 * publishes something, so nothing stale or another account's leaks through.
 */

type Entry = { value: unknown; at: number };

const store = new Map<string, Entry>();

/** The snapshot under `key` if it is younger than `maxAgeMs`. */
export function readViewCache<T>(key: string, maxAgeMs: number): T | undefined {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.at > maxAgeMs) {
        store.delete(key);
        return undefined;
    }
    return entry.value as T;
}

export function writeViewCache<T>(key: string, value: T): void {
    store.set(key, { value, at: Date.now() });
}

export function clearViewCache(): void {
    store.clear();
}
