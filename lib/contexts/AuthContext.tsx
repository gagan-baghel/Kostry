'use client';

import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
    startTransition,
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

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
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
            startTransition(() => setLoading(false));
            return;
        }
        // One update. `loading` used to flip at normal priority while `user`
        // waited in a transition, so for one render the app looked finished
        // loading with nobody signed in and painted the signed-out UI.
        rememberAccount(next);
        startTransition(() => {
            setUser(next);
            setLoading(false);
        });
    }, []);

    // Keep the pre-paint hint (app/layout.tsx) true to the real session, e.g.
    // after sign-in, sign-out, or a hint left behind by an expired session.
    useEffect(() => {
        if (loading) return;
        applyAuthHint(!!user);
    }, [user, loading]);

    useEffect(() => {
        refreshUser();
    }, [refreshUser]);

    const googleLogin = useCallback(async (credential: string | { code: string }) => {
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
        const result: GoogleLoginResult = {
            user,
            wasCreated: Boolean(data.wasCreated),
            needsOnboarding: Boolean(data.needsOnboarding),
        };

        startTransition(() => {
            setUser(user);
            setLoading(false);
        });

        return result;
    }, []);

    const logout = useCallback(async () => {
        ++authRevision.current;
        try {
            await apiFetch('/api/auth/logout', { method: 'POST' });
            await clearLocalAccountData();
            startTransition(() => {
                setUser(null);
            });
        } catch {
            window.alert('Unable to log out. Please retry.');
        }
    }, []);

    const contextValue = useMemo(
        () => ({
            user,
            loading,
            googleLogin,
            refreshUser,
            logout,
            isAuthenticated: !!user,
        }),
        [user, loading, googleLogin, refreshUser, logout],
    );

    return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        if (process.env.NODE_ENV !== 'production') {
            console.error('useAuth was called without an AuthProvider. Falling back to unauthenticated state.');
        }
        return fallbackAuthContext;
    }
    return context;
}
