'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Keep an unsent form in localStorage so a closed tab, a crash or a lost
 * connection doesn't throw away someone's chapter. Restores once per key,
 * saves half a second after the last change, and `clear()` on publish.
 *
 * `key` is null until it can be built (e.g. before the user loads), and should
 * include the user id so a shared device never offers one person's draft to
 * another. Storage can be unavailable (private mode, blocked site data), so
 * every access is best-effort.
 */
export function useDraft<T>(key: string | null, value: T, restore: (draft: T) => void) {
    const saving = useRef(false);

    useEffect(() => {
        saving.current = false;
        if (!key) return;
        try {
            const saved = localStorage.getItem(key);
            if (saved) restore(JSON.parse(saved));
        } catch {
            // Unreadable or unavailable: start from a blank form.
        }
        saving.current = true;
        // Deliberately keyed on `key` alone: restore once per key, even though
        // `restore` is usually a fresh inline closure on every render.
    }, [key]);

    useEffect(() => {
        if (!key || !saving.current) return;
        const timer = setTimeout(() => {
            // Re-checked at fire time: a save queued just before publishing
            // must not resurrect the draft that clear() just removed.
            if (!saving.current) return;
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch {
                // Quota or unavailable storage: nothing useful to do.
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [key, value]);

    return useCallback(() => {
        saving.current = false;
        if (!key) return;
        try {
            localStorage.removeItem(key);
        } catch {
            // Unavailable storage: nothing was saved either.
        }
    }, [key]);
}
