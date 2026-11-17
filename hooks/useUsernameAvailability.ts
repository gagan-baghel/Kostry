'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch, isAbortError } from '@/lib/client/api';
import { useDebounce } from '@/hooks/use-debounce';

type Availability = { available: boolean; suggestions: string[] };
export type UsernameStatus = { available: boolean | null; suggestions: string[]; message: string };

const CHECK_DELAY_MS = 450;
const MIN_LENGTH = 3;
const IDLE: UsernameStatus = { available: null, suggestions: [], message: '' };

const toStatus = (data: Availability): UsernameStatus => ({
    available: data.available,
    suggestions: data.suggestions || [],
    message: data.available ? 'Username available.' : 'Username already taken.',
});

/**
 * Live "is this username free?" for the settings form: checks once typing
 * pauses, caches answers per name, cancels stale requests, and stays quiet for
 * the user's current name.
 */
export function useUsernameAvailability(username: string, currentUsername: string) {
    const cache = useRef<Map<string, Availability>>(new Map());
    const [status, setStatus] = useState<UsernameStatus>(IDLE);
    const [checkedName, setCheckedName] = useState<string | null>(null);

    const value = username.trim();
    const debounced = useDebounce(value, CHECK_DELAY_MS);
    const needsCheck = value.length >= MIN_LENGTH && value !== currentUsername;

    useEffect(() => {
        if (!needsCheck || debounced !== value) return;
        const key = value.toLowerCase();
        const cached = cache.current.get(key);
        if (cached) {
            setStatus(toStatus(cached));
            setCheckedName(value);
            return;
        }

        const controller = new AbortController();
        apiFetch<Availability>(`/api/users/username-check?username=${encodeURIComponent(value)}`, {
            signal: controller.signal,
        })
            .then((data) => {
                cache.current.set(key, data);
                setStatus(toStatus(data));
            })
            .catch((error) => {
                if (!isAbortError(error)) setStatus(IDLE);
            })
            .finally(() => {
                if (!controller.signal.aborted) setCheckedName(value);
            });
        return () => controller.abort();
    }, [debounced, value, needsCheck]);

    // Derived, so it can never get stuck: idle names show nothing, and a name
    // is "checking" until the answer for exactly that name has arrived.
    return {
        checking: needsCheck && checkedName !== value,
        status: needsCheck && checkedName === value ? status : IDLE,
    };
}
