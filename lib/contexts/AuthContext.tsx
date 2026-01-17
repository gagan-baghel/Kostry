'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

interface User {
    id: string;
    _id: string;
    username: string;
    email: string;
    displayName: string;
    role: string;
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
    signup: (username: string, email: string, password: string, displayName: string, age?: number) => Promise<void>;
    logout: () => void;
    isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    // PERFORMANCE: Memoize fetchUser to prevent recreation on every render
    const fetchUser = useCallback(async (authToken: string) => {
        try {
            const response = await fetch('/api/auth/me', {
                headers: {
                    Authorization: `Bearer ${authToken}`,
                },
            });

            if (response.ok) {
                const data = await response.json();
                setUser(data.user);
            } else {
                // Token invalid, clear it
                localStorage.removeItem('kostry_token');
                setToken(null);
            }
        } catch (error) {
            console.error('Failed to fetch user:', error);
            localStorage.removeItem('kostry_token');
            setToken(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Check for stored token on mount
        const storedToken = localStorage.getItem('kostry_token');
        if (storedToken) {
            setToken(storedToken);
            fetchUser(storedToken);
        } else {
            setLoading(false);
        }
    }, [fetchUser]);

    // PERFORMANCE: Memoize login to prevent recreation on every render
    const login = useCallback(async (email: string, password: string) => {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Login failed');
        }

        const data = await response.json();
        setUser(data.user);
        setToken(data.token);
        localStorage.setItem('kostry_token', data.token);
    }, []);

    // PERFORMANCE: Memoize signup to prevent recreation on every render
    const signup = useCallback(async (
        username: string,
        email: string,
        password: string,
        displayName: string,
        age?: number
    ) => {
        const response = await fetch('/api/auth/signup', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, email, password, displayName, age }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Signup failed');
        }

        const data = await response.json();
        setUser(data.user);
        setToken(data.token);
        localStorage.setItem('kostry_token', data.token);
    }, []);

    // PERFORMANCE: Memoize logout to prevent recreation on every render
    const logout = useCallback(() => {
        setUser(null);
        setToken(null);
        localStorage.removeItem('kostry_token');
    }, []);

    // PERFORMANCE: Memoize context value to prevent all consumers from re-rendering
    // when the object reference changes but values haven't
    const contextValue = useMemo(() => ({
        user,
        token,
        loading,
        login,
        signup,
        logout,
        isAuthenticated: !!user,
    }), [user, token, loading, login, signup, logout]);

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
