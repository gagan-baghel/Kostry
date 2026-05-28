'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, startTransition } from 'react';
import type { AuthUserResponse } from '@/lib/auth/user';

type User = AuthUserResponse;
type GoogleLoginResult = {
    user: User | null;
    wasCreated: boolean;
    needsOnboarding: boolean;
};

interface AuthContextType {
    user: User | null;
    loading: boolean;
    googleLogin: (credential: string) => Promise<GoogleLoginResult>;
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

    const refreshUser = useCallback(async () => {
        try {
            const response = await fetch('/api/auth/me', {
                credentials: 'include',
            });

            if (response.ok) {
                const data = await response.json();
                startTransition(() => {
                    setUser(data.user);
                });
            } else {
                startTransition(() => {
                    setUser(null);
                });
            }
        } catch (error) {
            console.error('Failed to fetch user:', error);
            startTransition(() => {
                setUser(null);
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshUser();
    }, [refreshUser]);

    const googleLogin = useCallback(async (credential: string) => {
        const response = await fetch('/api/auth/google', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({
                credential,
            }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.error || 'Failed to sign in with Google.');
        }

        const user = data.user || null;
        const result: GoogleLoginResult = {
            user,
            wasCreated: Boolean(data.wasCreated),
            needsOnboarding: Boolean(data.needsOnboarding),
        };

        startTransition(() => {
            setUser(user);
        });

        return result;
    }, []);

    const logout = useCallback(async () => {
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include',
            });
        } catch {
            // Ignore sign-out errors to avoid blocking UI
        } finally {
            startTransition(() => {
                setUser(null);
            });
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
