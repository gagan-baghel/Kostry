'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/client/api';

type Availability = { available: boolean; suggestions: string[] };
export type UsernameStatus = { available: boolean | null; suggestions: string[]; message: string };

const CHECK_DELAY_MS = 450;
const MIN_LENGTH = 3;

/**
 * Live "is this username free?" for the settings form: waits until typing
 * pauses, caches answers per name, and stays quiet for the user's current name.
 */
export function useUsernameAvailability(username: string, currentUsername: string) {
    const usernameCache = useRef<Map<string, Availability>>(new Map());
    const [usernameChecking, setUsernameChecking] = useState(false);
    const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>({
        available: null,
        suggestions: [],
        message: '',
    });

    const normalizedUsername = username.trim();

    useEffect(() => {
        const value = normalizedUsername;
        if (!value || value.length < MIN_LENGTH || value === currentUsername) {
            setUsernameStatus({ available: null, suggestions: [], message: '' });
            return;
        }

        const cached = usernameCache.current.get(value.toLowerCase());
        if (cached) {
            setUsernameStatus({
                available: cached.available,
                suggestions: cached.suggestions,
                message: cached.available ? 'Username available.' : 'Username already taken.',
            });
            return;
        }

        setUsernameChecking(true);
        const timer = setTimeout(async () => {
            try {
                const data = await apiFetch<Availability>(
                    `/api/users/username-check?username=${encodeURIComponent(value)}`,
                );
                usernameCache.current.set(value.toLowerCase(), data);
                setUsernameStatus({
                    available: data.available,
                    suggestions: data.suggestions || [],
                    message: data.available ? 'Username available.' : 'Username already taken.',
                });
            } catch {
                setUsernameStatus({ available: null, suggestions: [], message: '' });
            } finally {
                setUsernameChecking(false);
            }
        }, CHECK_DELAY_MS);

        return () => clearTimeout(timer);
    }, [currentUsername, normalizedUsername]);

    return { checking: usernameChecking, status: usernameStatus };
}
