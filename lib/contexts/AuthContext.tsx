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

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const authRevision = useRef(0);

    const refreshUser = useCallback(async () => {
        const revision = ++authRevision.current;
        let next: User | null = null;
        try {
            next = (await apiFetch<{ user: User }>('/api/auth/me')).user;
        } catch (error) {
            // A 401 just means signed out; anything else is worth a console line.
            if (!(error instanceof ApiError && error.status === 401)) console.error('Failed to fetch user:', error);
        }
        // One update. `loading` used to flip at normal priority while `user`
        // waited in a transition, so for one render the app looked finished
        // loading with nobody signed in and painted the signed-out UI.
        if (revision !== authRevision.current) return;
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
        document.documentElement.dataset.auth = user ? 'in' : 'out';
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
