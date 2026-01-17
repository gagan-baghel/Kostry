'use client';

import { create } from 'zustand';

/**
 * Data structure for a single like target (story or chapter)
 */
export interface LikeData {
    /** Whether the current user has liked this target */
    liked: boolean;
    /** Total like count for this target */
    likeCount: number;
    /** Whether an API request is currently in-flight */
    pending: boolean;
    /** Timestamp of last successful sync with backend */
    lastSynced: number;
}

/**
 * Target key format: "story_<id>" or "chapter_<id>"
 */
export type TargetKey = `story_${string}` | `chapter_${string}`;

/**
 * Zustand store state and actions for like management
 */
interface LikeStore {
    // State
    likes: Map<TargetKey, LikeData>;

    // Read actions
    getLikeState: (targetKey: TargetKey) => LikeData | undefined;
    isLocked: (targetKey: TargetKey) => boolean;

    // Write actions
    initializeLike: (targetKey: TargetKey, liked: boolean, likeCount: number) => void;
    optimisticLike: (targetKey: TargetKey) => void;
    optimisticUnlike: (targetKey: TargetKey) => void;
    syncFromBackend: (targetKey: TargetKey, liked: boolean, likeCount: number) => void;
    lock: (targetKey: TargetKey) => void;
    unlock: (targetKey: TargetKey) => void;
    rollback: (targetKey: TargetKey, liked: boolean, likeCount: number) => void;
}

/**
 * Creates a target key for store lookup
 */
export function createTargetKey(targetType: 'story' | 'chapter', targetId: string): TargetKey {
    return `${targetType}_${targetId}` as TargetKey;
}

/**
 * Global Zustand store for like state management
 * 
 * Features:
 * - Centralized like state across all components
 * - Per-target request locking to prevent race conditions
 * - Optimistic updates with rollback capability
 * - Backend reconciliation (server is always source of truth)
 */
export const useLikeStore = create<LikeStore>((set, get) => ({
    likes: new Map(),

    getLikeState: (targetKey: TargetKey) => {
        return get().likes.get(targetKey);
    },

    isLocked: (targetKey: TargetKey) => {
        const likeData = get().likes.get(targetKey);
        return likeData?.pending ?? false;
    },

    initializeLike: (targetKey: TargetKey, liked: boolean, likeCount: number) => {
        set((state) => {
            const newLikes = new Map(state.likes);
            const existing = newLikes.get(targetKey);

            // Only initialize if not already present or if data is stale (> 30 seconds)
            if (!existing || Date.now() - existing.lastSynced > 30000) {
                newLikes.set(targetKey, {
                    liked,
                    likeCount,
                    pending: existing?.pending ?? false, // Preserve pending state if exists
                    lastSynced: Date.now(),
                });
            }

            return { likes: newLikes };
        });
    },

    optimisticLike: (targetKey: TargetKey) => {
        set((state) => {
            const newLikes = new Map(state.likes);
            const current = newLikes.get(targetKey);

            if (current && !current.liked) {
                newLikes.set(targetKey, {
                    ...current,
                    liked: true,
                    likeCount: current.likeCount + 1,
                });
            } else if (!current) {
                // Initialize with liked state if not present
                newLikes.set(targetKey, {
                    liked: true,
                    likeCount: 1,
                    pending: false,
                    lastSynced: 0,
                });
            }

            return { likes: newLikes };
        });
    },

    optimisticUnlike: (targetKey: TargetKey) => {
        set((state) => {
            const newLikes = new Map(state.likes);
            const current = newLikes.get(targetKey);

            if (current && current.liked) {
                newLikes.set(targetKey, {
                    ...current,
                    liked: false,
                    likeCount: Math.max(0, current.likeCount - 1),
                });
            }

            return { likes: newLikes };
        });
    },

    syncFromBackend: (targetKey: TargetKey, liked: boolean, likeCount: number) => {
        set((state) => {
            const newLikes = new Map(state.likes);
            const current = newLikes.get(targetKey);

            // Backend response ALWAYS overrides client state
            newLikes.set(targetKey, {
                liked,
                likeCount,
                pending: current?.pending ?? false,
                lastSynced: Date.now(),
            });

            return { likes: newLikes };
        });
    },

    lock: (targetKey: TargetKey) => {
        set((state) => {
            const newLikes = new Map(state.likes);
            const current = newLikes.get(targetKey);

            if (current) {
                newLikes.set(targetKey, { ...current, pending: true });
            } else {
                newLikes.set(targetKey, {
                    liked: false,
                    likeCount: 0,
                    pending: true,
                    lastSynced: 0,
                });
            }

            return { likes: newLikes };
        });
    },

    unlock: (targetKey: TargetKey) => {
        set((state) => {
            const newLikes = new Map(state.likes);
            const current = newLikes.get(targetKey);

            if (current) {
                newLikes.set(targetKey, { ...current, pending: false });
            }

            return { likes: newLikes };
        });
    },

    rollback: (targetKey: TargetKey, liked: boolean, likeCount: number) => {
        set((state) => {
            const newLikes = new Map(state.likes);

            newLikes.set(targetKey, {
                liked,
                likeCount,
                pending: false,
                lastSynced: Date.now(),
            });

            return { likes: newLikes };
        });
    },
}));

/**
 * Hook to select like state for a specific target
 * Returns undefined if target hasn't been initialized
 */
export function useLikeState(targetType: 'story' | 'chapter', targetId: string) {
    const targetKey = createTargetKey(targetType, targetId);
    return useLikeStore((state) => state.likes.get(targetKey));
}

/**
 * Hook to get like store actions
 */
export function useLikeActions() {
    return useLikeStore((state) => ({
        initializeLike: state.initializeLike,
        optimisticLike: state.optimisticLike,
        optimisticUnlike: state.optimisticUnlike,
        syncFromBackend: state.syncFromBackend,
        isLocked: state.isLocked,
        lock: state.lock,
        unlock: state.unlock,
        rollback: state.rollback,
    }));
}
