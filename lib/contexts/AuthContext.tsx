'use client';

import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
    useSyncExternalStore,
} from 'react';
import type { AuthUserResponse } from '@/lib/auth/user';
import { clearLocalAccountData } from '@/lib/auth/client-cleanup';
import { rememberAccount } from '@/lib/client/remembered-account';
import { ApiError, apiFetch } from '@/lib/client/api';
import { applyAuthHint } from '@/lib/client/auth-hint';

type User = AuthUserResponse;
type GoogleLoginResult = {
    user: User | null;
    wasCreated: boolean;
    needsOnboarding: boolean;
};

interface AuthContextType {
    user: User | null;
    loading: boolean;
    googleLogin: (credential: string | { code: string }) => Promise<GoogleLoginResult>;
    refreshUser: () => Promise<void>;
    logout: () => Promise<void>;
    isAuthenticated: boolean;
}

type AuthState = { user: User | null; loading: boolean };

/**
 * What every component sees while hydrating: the session check has not
 * answered. It is exactly what the server rendered with, so hydration matches.
 */
const PENDING: AuthState = { user: null, loading: true };

/**
 * The session lives outside React state and is read through
 * useSyncExternalStore with PENDING as the server snapshot.
 *
 * With plain context state, a fast /api/auth/me could answer before React had
 * hydrated the whole page (the page body hydrates after the root, inside its
 * loading boundary). The signed-in value then reached components still
 * hydrating against signed-out server HTML: a hydration mismatch (React #418),
 * after which React threw that HTML away and rebuilt it on the client. That
 * rebuild is what flashed the signed-out page for signed-in readers.
 * useSyncExternalStore hydrates every component with the server snapshot and
 * only then re-renders with the real session, so the mismatch cannot happen.
 */
function createAuthStore() {
    let state = PENDING;
    const listeners = new Set<() => void>();
    return {
        get: () => state,
        set(next: Partial<AuthState>) {
            state = { ...state, ...next };
            listeners.forEach((listener) => listener());
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}

type AuthStore = ReturnType<typeof createAuthStore>;
type AuthActions = Pick<AuthContextType, 'googleLogin' | 'refreshUser' | 'logout'>;

const AuthContext = createContext<{ store: AuthStore; actions: AuthActions } | undefined>(undefined);
const getServerSnapshot = () => PENDING;

const fallbackAuthContext: AuthContextType = {
    user: null,
    loading: true,
    googleLogin: async () => {
        throw new Error('AuthProvider is not initialized');
    },
    refreshUser: async () => {},
    logout: async () => {},
    isAuthenticated: false,
};

/** Waits before re-checking the session after a failed (non-401) attempt. */
const SESSION_CHECK_RETRIES = [500, 1500, 4000];

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [store] = useState(createAuthStore);
    const authRevision = useRef(0);

    const refreshUser = useCallback(async () => {
        const revision = ++authRevision.current;
        // Only an answer counts. A 401 means signed out; a network error,
        // timeout or 5xx means "not known yet" and is retried. Treating those as
        // signed out painted the whole signed-out page for a signed-in reader
        // whenever /api/auth/me hiccuped (a cold start, a flaky connection).
        let next: User | null = null;
        let answered = false;
        for (let attempt = 0; attempt <= SESSION_CHECK_RETRIES.length; attempt += 1) {
            try {
                next = (await apiFetch<{ user: User }>('/api/auth/me')).user;
                answered = true;
                break;
            } catch (error) {
                if (error instanceof ApiError && error.status === 401) {
                    answered = true;
                    break;
                }
                if (attempt === SESSION_CHECK_RETRIES.length) {
                    console.error('Session check failed:', error);
                    break;
                }
                await new Promise((resolve) => setTimeout(resolve, SESSION_CHECK_RETRIES[attempt]));
                if (revision !== authRevision.current) return;
            }
        }
        if (revision !== authRevision.current) return;
        // Still no answer: keep whoever is already signed in rather than signing
        // them out on screen. On first load that is nobody, so the page settles
        // on signed out (the API is down, so nothing personal would work anyway).
        if (!answered) {
            store.set({ loading: false });
            return;
        }
        rememberAccount(next);
        // One update for both fields, so no render ever sees "done loading,
        // nobody signed in" on the way to a signed-in state.
        store.set({ user: next, loading: false });
    }, [store]);

    // Keep the pre-paint hint (app/layout.tsx) true to the real session, e.g.
    // after sign-in, sign-out, or a hint left behind by an expired session.
    useEffect(
        () =>
            store.subscribe(() => {
                const { user, loading } = store.get();
                if (!loading) applyAuthHint(!!user);
            }),
        [store],
    );

    useEffect(() => {
        refreshUser();
    }, [refreshUser]);

    const googleLogin = useCallback(
        async (credential: string | { code: string }) => {
            ++authRevision.current;
            const data = await apiFetch<{ user?: User; wasCreated?: boolean; needsOnboarding?: boolean }>(
                '/api/auth/google',
                {
                    method: 'POST',
                    headers: typeof credential === 'string' ? undefined : { 'X-Requested-With': 'XmlHttpRequest' },
                    json: typeof credential === 'string' ? { credential } : credential,
                },
            );

            const user = data.user || null;
            rememberAccount(user);
            store.set({ user, loading: false });
            return {
                user,
                wasCreated: Boolean(data.wasCreated),
                needsOnboarding: Boolean(data.needsOnboarding),
            } satisfies GoogleLoginResult;
        },
        [store],
    );

    const logout = useCallback(async () => {
        ++authRevision.current;
        try {
            await apiFetch('/api/auth/logout', { method: 'POST' });
            await clearLocalAccountData();
            store.set({ user: null, loading: false });
        } catch {
            window.alert('Unable to log out. Please retry.');
        }
    }, [store]);

    const value = useMemo(
        () => ({ store, actions: { googleLogin, refreshUser, logout } }),
        [store, googleLogin, refreshUser, logout],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const noStore: AuthStore = { get: getServerSnapshot, set: () => {}, subscribe: () => () => {} };

export function useAuth(): AuthContextType {
    const context = useContext(AuthContext);
    if (context === undefined && process.env.NODE_ENV !== 'production') {
        console.error('useAuth was called without an AuthProvider. Falling back to unauthenticated state.');
    }
    const store = context?.store ?? noStore;
    const { user, loading } = useSyncExternalStore(store.subscribe, store.get, getServerSnapshot);
    const actions = context?.actions ?? fallbackAuthContext;
    return useMemo(
        () => ({
            user,
            loading,
            isAuthenticated: !!user,
            googleLogin: actions.googleLogin,
            refreshUser: actions.refreshUser,
            logout: actions.logout,
        }),
        [user, loading, actions],
    );
}
