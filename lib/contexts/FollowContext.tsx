'use client';

import React, { createContext, useContext, useState, useCallback, useRef, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { withCsrf } from '@/lib/utils/csrf';

interface FollowChangeData {
    userId: string;
    isFollowing: boolean;
    followersCount?: number;
    followingCount?: number;
}

interface FollowContextType {
    followingMap: Record<string, boolean>;
    isFollowing: (userId: string) => boolean;
    toggleFollow: (userId: string, username: string) => Promise<boolean>;
    setFollowStatus: (userId: string, status: boolean, force?: boolean) => void;
    clearFollowState: () => void;
    subscribeToFollowChanges: (callback: (data: FollowChangeData) => void) => () => void;
    version: number;
}

const FollowContext = createContext<FollowContextType | undefined>(undefined);

export function FollowProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
    const [version, setVersion] = useState(0);
    const inFlightRequests = useRef<Set<string>>(new Set());
    const changeListeners = useRef<Set<(data: FollowChangeData) => void>>(new Set());

    const isFollowing = useCallback((userId: string): boolean => {
        return followingMap[userId] || false;
    }, [followingMap]);

    const setFollowStatus = useCallback((userId: string, status: boolean, force = false) => {
        setFollowingMap(prev => {
            // Only update if forcing or if not currently in flight
            if (!force && inFlightRequests.current.has(userId)) {
                return prev;
            }

            if (prev[userId] === status) return prev;

            return {
                ...prev,
                [userId]: status
            };
        });
        setVersion(v => v + 1);
    }, []);

    const notifyListeners = useCallback((data: FollowChangeData) => {
        changeListeners.current.forEach(listener => {
            try {
                listener(data);
            } catch (error) {
                console.error('Error in follow change listener:', error);
            }
        });
    }, []);

    const toggleFollow = useCallback(async (userId: string, username: string): Promise<boolean> => {
        if (!user) {
            console.error('User must be authenticated to follow');
            throw new Error('Authentication required');
        }

        if (inFlightRequests.current.has(userId)) {
            return followingMap[userId] || false;
        }

        const currentStatus = followingMap[userId] || false;
        const newStatus = !currentStatus;

        inFlightRequests.current.add(userId);

        // Optimistic update
        setFollowingMap(prev => ({
            ...prev,
            [userId]: newStatus
        }));
        setVersion(v => v + 1);

        try {
            const response = await fetch(`/api/users/${username}/follow`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || 'Failed to update follow status');
            }

            const data = await response.json();

            // Explicitly update with server response
            setFollowingMap(prev => ({
                ...prev,
                [userId]: data.isFollowing
            }));
            setVersion(v => v + 1);

            // Notify listeners
            notifyListeners({
                userId,
                isFollowing: data.isFollowing,
                followersCount: data.followersCount,
                followingCount: data.followingCount
            });

            return data.isFollowing;

        } catch (error) {
            console.error('Error toggling follow:', error);

            // Rollback on error
            setFollowingMap(prev => ({
                ...prev,
                [userId]: currentStatus
            }));
            setVersion(v => v + 1);
            throw error;
        } finally {
            inFlightRequests.current.delete(userId);
        }
    }, [user, followingMap, notifyListeners]);

    const subscribeToFollowChanges = useCallback((callback: (data: FollowChangeData) => void) => {
        changeListeners.current.add(callback);
        return () => {
            changeListeners.current.delete(callback);
        };
    }, []);

    const clearFollowState = useCallback(() => {
        setFollowingMap({});
        setVersion(0);
    }, []);

    // PERFORMANCE: Memoize context value to prevent all consumers from re-rendering
    // when the object reference changes but values haven't
    const contextValue = useMemo(() => ({
        followingMap,
        isFollowing,
        toggleFollow,
        setFollowStatus,
        clearFollowState,
        subscribeToFollowChanges,
        version
    }), [followingMap, isFollowing, toggleFollow, setFollowStatus, clearFollowState, subscribeToFollowChanges, version]);

    return (
        <FollowContext.Provider value={contextValue}>
            {children}
        </FollowContext.Provider>
    );
}

export function useFollow() {
    const context = useContext(FollowContext);
    if (context === undefined) {
        throw new Error('useFollow must be used within a FollowProvider');
    }
    return context;
}
