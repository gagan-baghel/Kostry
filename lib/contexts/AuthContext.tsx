'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, startTransition } from 'react';
import type { AuthUserResponse } from '@/lib/auth/user';
import { clearLocalAccountData } from '@/lib/auth/client-cleanup';
import { rememberAccount } from '@/lib/client/remembered-account';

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
            const response = await fetch('/api/auth/me', {
                credentials: 'include',
            });
            if (response.ok) {
                const data = await response.json();
                next = data.user;
            }
        } catch (error) {
            console.error('Failed to fetch user:', error);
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
        const response = await fetch('/api/auth/google', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(typeof credential === 'string' ? {} : { 'X-Requested-With': 'XmlHttpRequest' }),
            },
            credentials: 'include',
            body: JSON.stringify(typeof credential === 'string' ? { credential } : credential),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.error || 'Failed to sign in with Google.');
        }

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
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include',
            });
            if (!response.ok) throw new Error('Unable to log out. Please retry.');
            await clearLocalAccountData();
            startTransition(() => {
                setUser(null);
            });
        } catch {
            window.alert('Unable to log out. Please retry.');
        }
    }, []);

    const contextValue = useMemo(() => ({
        user,
        loading,
        googleLogin,
        refreshUser,
        logout,
        isAuthenticated: !!user,
    }), [user, loading, googleLogin, refreshUser, logout]);

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    );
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
