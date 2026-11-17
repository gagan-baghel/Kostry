'use client';

import React, { createContext, useContext, useCallback, useMemo, useSyncExternalStore } from 'react';
import { useAuth } from './AuthContext';
import { apiFetch } from '@/lib/client/api';

interface FollowChangeData {
    userId: string;
    isFollowing: boolean;
    followersCount?: number;
    followingCount?: number;
}

interface FollowActions {
    toggleFollow: (userId: string, username: string) => Promise<boolean>;
    setFollowStatus: (userId: string, status: boolean, force?: boolean) => void;
    clearFollowState: () => void;
    subscribeToFollowChanges: (callback: (data: FollowChangeData) => void) => () => void;
}

interface FollowState {
    followingMap: Record<string, boolean>;
}

interface FollowStore {
    getState: () => FollowState;
    setState: (updater: (prev: FollowState) => FollowState) => void;
    subscribe: (listener: () => void) => () => void;
}

const FollowStoreContext = createContext<FollowStore | undefined>(undefined);
const FollowActionsContext = createContext<FollowActions | undefined>(undefined);

function createFollowStore(): FollowStore {
    let state: FollowState = { followingMap: {} };
    const listeners = new Set<() => void>();
    return {
        getState: () => state,
        setState: (updater) => {
            const next = updater(state);
            if (next === state) return;
            state = next;
            listeners.forEach((listener) => listener());
        },
        subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
}

export function FollowProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const store = useMemo(() => createFollowStore(), [user?._id]);
    const inFlightRequests = useMemo(() => ({ current: new Set<string>() }), [store]);
    const changeListeners = useMemo(() => ({ current: new Set<(data: FollowChangeData) => void>() }), [store]);

    const setFollowStatus = useCallback(
        (userId: string, status: boolean, force = false) => {
            store.setState((prev) => {
                // Only update if forcing or if not currently in flight
                if (!force && inFlightRequests.current.has(userId)) {
                    return prev;
                }

                if (prev.followingMap[userId] === status) return prev;

                return {
                    ...prev,
                    followingMap: {
                        ...prev.followingMap,
                        [userId]: status,
                    },
                };
            });
        },
        [store, inFlightRequests],
    );

    const notifyListeners = useCallback(
        (data: FollowChangeData) => {
            changeListeners.current.forEach((listener) => {
                try {
                    listener(data);
                } catch (error) {
                    console.error('Error in follow change listener:', error);
                }
            });
        },
        [changeListeners],
    );

    const toggleFollow = useCallback(
        async (userId: string, username: string): Promise<boolean> => {
            if (!user) {
                console.error('User must be authenticated to follow');
                throw new Error('Authentication required');
            }

            if (inFlightRequests.current.has(userId)) {
                return store.getState().followingMap[userId] || false;
            }

            const currentStatus = store.getState().followingMap[userId] || false;
            const newStatus = !currentStatus;

            inFlightRequests.current.add(userId);

            // Optimistic update
            store.setState((prev) => ({
                ...prev,
                followingMap: {
                    ...prev.followingMap,
                    [userId]: newStatus,
                },
            }));

            try {
                const data = await apiFetch<{ isFollowing: boolean; followersCount: number; followingCount: number }>(
                    `/api/users/${encodeURIComponent(username)}/follow`,
                    { method: 'POST' },
                );

                // Explicitly update with server response
                store.setState((prev) => ({
                    ...prev,
                    followingMap: {
                        ...prev.followingMap,
                        [userId]: data.isFollowing,
                    },
                }));

                // Notify listeners
                notifyListeners({
                    userId,
                    isFollowing: data.isFollowing,
                    followersCount: data.followersCount,
                    followingCount: data.followingCount,
                });

                return data.isFollowing;
            } catch (error) {
                console.error('Error toggling follow:', error);

                // Rollback on error
                store.setState((prev) => ({
                    ...prev,
                    followingMap: {
                        ...prev.followingMap,
                        [userId]: currentStatus,
                    },
                }));
                throw error;
            } finally {
                inFlightRequests.current.delete(userId);
            }
        },
        [user, notifyListeners, store, inFlightRequests],
    );

    const subscribeToFollowChanges = useCallback(
        (callback: (data: FollowChangeData) => void) => {
            changeListeners.current.add(callback);
            return () => {
                changeListeners.current.delete(callback);
            };
        },
        [changeListeners],
    );

    const clearFollowState = useCallback(() => {
        store.setState(() => ({ followingMap: {} }));
    }, [store]);

    const actionsValue = useMemo(
        () => ({
            toggleFollow,
            setFollowStatus,
            clearFollowState,
            subscribeToFollowChanges,
        }),
        [toggleFollow, setFollowStatus, clearFollowState, subscribeToFollowChanges],
    );

    return (
        <FollowStoreContext.Provider value={store}>
            <FollowActionsContext.Provider value={actionsValue}>{children}</FollowActionsContext.Provider>
        </FollowStoreContext.Provider>
    );
}

export function useFollowActions() {
    const context = useContext(FollowActionsContext);
    if (context === undefined) {
        throw new Error('useFollowActions must be used within a FollowProvider');
    }
    return context;
}

export function useIsFollowing(userId: string) {
    const store = useContext(FollowStoreContext);
    if (!store) {
        throw new Error('useIsFollowing must be used within a FollowProvider');
    }
    return useSyncExternalStore(
        store.subscribe,
        () => store.getState().followingMap[userId] || false,
        () => false,
    );
}

export function useFollow() {
    const actions = useFollowActions();
    const store = useContext(FollowStoreContext);
    if (!store) {
        throw new Error('useFollow must be used within a FollowProvider');
    }
    const followingMap = useSyncExternalStore(
        store.subscribe,
        () => store.getState().followingMap,
        () => ({}) as Record<string, boolean>,
    );
    const isFollowing = useCallback((id: string) => followingMap[id] || false, [followingMap]);
    return { ...actions, followingMap, isFollowing };
}
