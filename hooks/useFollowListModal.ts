'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/client/api';
import type { UserPreview } from '@/components/profile/UserListModal';

type ListType = 'followers' | 'following';
type FollowPage = {
    followers?: UserPreview[];
    following?: UserPreview[];
    hasMore?: boolean;
    nextCursor?: string | null;
};

/**
 * State for the followers / following modal on a profile: opens on the first
 * page, loads more by cursor, and seeds the shared follow state with each row.
 * Spread the result's `modalProps` onto <UserListModal>.
 */
export function useFollowListModal(username: string, setFollowStatus: (userId: string, isFollowing: boolean) => void) {
    const [open, setOpen] = useState(false);
    const [type, setType] = useState<ListType>('followers');
    const [users, setUsers] = useState<UserPreview[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [cursor, setCursor] = useState<string | null>(null);

    const fetchPage = async (listType: ListType, pageCursor: string | null) => {
        const query = pageCursor ? `?cursor=${encodeURIComponent(pageCursor)}` : '';
        const data = await apiFetch<FollowPage>(`/api/users/${username}/${listType}${query}`);
        const list = data[listType] || [];
        for (const user of list) {
            if (typeof user.isFollowing === 'boolean') setFollowStatus(user._id, user.isFollowing);
        }
        setHasMore(Boolean(data.hasMore));
        setCursor(data.nextCursor ?? null);
        return list;
    };

    const openList = async (listType: ListType) => {
        setOpen(true);
        setType(listType);
        setLoading(true);
        setUsers([]);
        setHasMore(false);
        setCursor(null);
        try {
            setUsers(await fetchPage(listType, null));
        } catch (error) {
            console.error(`Failed to fetch ${listType}:`, error);
        } finally {
            setLoading(false);
        }
    };

    const loadMore = async () => {
        // No cursor means the server reported no further pages.
        if (!cursor || loadingMore) return;
        setLoadingMore(true);
        try {
            const more = await fetchPage(type, cursor);
            setUsers((prev) => [...prev, ...more]);
        } catch (error) {
            console.error(`Failed to fetch more ${type}:`, error);
        } finally {
            setLoadingMore(false);
        }
    };

    return {
        openList,
        modalProps: {
            isOpen: open,
            onClose: () => setOpen(false),
            title: type === 'followers' ? 'Followers' : 'Following',
            users,
            loading,
            hasMore,
            loadingMore,
            onLoadMore: loadMore,
        },
    };
}
