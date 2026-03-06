'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useClerk, useSignIn, useSignUp, useUser } from '@clerk/nextjs';

interface User {
    id: string;
    _id: string;
    username: string;
    email: string;
    displayName: string;
    role: string;
    visibility?: string;
    dob?: string;
    avatar?: string;
    bio?: string;
    location?: string;
    website?: string;
    achievements?: string[];
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    signup: (username: string, email: string, password: string, displayName: string, dob?: string) => Promise<void>;
    logout: () => void;
    isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const fallbackAuthContext: AuthContextType = {
    user: null,
    token: null,
    loading: true,
    login: async () => {
        throw new Error('AuthProvider is not initialized');
    },
    signup: async () => {
        throw new Error('AuthProvider is not initialized');
    },
    logout: () => {},
    isAuthenticated: false,
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const { isLoaded: userLoaded, isSignedIn } = useUser();
    const { signOut } = useClerk();
    const { signIn, setActive: setActiveSignIn, isLoaded: signInLoaded } = useSignIn();
    const { signUp, setActive: setActiveSignUp, isLoaded: signUpLoaded } = useSignUp();

    // PERFORMANCE: Memoize fetchUser to prevent recreation on every render
    const fetchUser = useCallback(async () => {
        try {
            const response = await fetch('/api/auth/me', {
                credentials: 'include',
            });

            if (response.ok) {
                const data = await response.json();
                setUser(data.user);
            } else {
                // Token invalid, clear it
                setUser(null);
            }
        } catch (error) {
            console.error('Failed to fetch user:', error);
            setUser(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!userLoaded) return;
        if (!isSignedIn) {
            setUser(null);
            setLoading(false);
            return;
        }
        // Check session on mount
        fetchUser();
    }, [fetchUser, isSignedIn, userLoaded]);

    // PERFORMANCE: Memoize login to prevent recreation on every render
    const login = useCallback(async (email: string, password: string) => {
        if (!signInLoaded || !signIn) {
            throw new Error('Authentication is not ready yet.');
        }
        const result = await signIn.create({
            identifier: email,
            password,
        });

        if (result.status === 'complete' && result.createdSessionId) {
            await setActiveSignIn({ session: result.createdSessionId });
            await fetchUser();
            return;
        }

        throw new Error('Login requires additional verification.');
    }, [fetchUser, setActiveSignIn, signIn, signInLoaded]);

    // PERFORMANCE: Memoize signup to prevent recreation on every render
    const signup = useCallback(async (
        username: string,
        email: string,
        password: string,
        displayName: string,
        dob?: string
    ) => {
        if (!signUpLoaded || !signUp) {
            throw new Error('Authentication is not ready yet.');
        }

        const result = await signUp.create({
            emailAddress: email,
            password,
            unsafeMetadata: {
                username,
                displayName,
                dob,
            },
        });

        if (result.status === 'complete' && result.createdSessionId) {
            await setActiveSignUp({ session: result.createdSessionId });
            await fetchUser();
            return;
        }

        throw new Error('Signup requires additional verification.');
    }, [fetchUser, setActiveSignUp, signUp, signUpLoaded]);

    // PERFORMANCE: Memoize logout to prevent recreation on every render
    const logout = useCallback(async () => {
        try {
            await signOut({ redirectUrl: '/login' });
        } catch {
            // Ignore sign-out errors to avoid blocking UI
        } finally {
            setUser(null);
        }
    }, [signOut]);

    // PERFORMANCE: Memoize context value to prevent all consumers from re-rendering
    // when the object reference changes but values haven't
    const contextValue = useMemo(() => ({
        user,
        token: null,
        loading,
        login,
        signup,
        logout,
        isAuthenticated: !!user,
    }), [user, loading, login, signup, logout]);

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
