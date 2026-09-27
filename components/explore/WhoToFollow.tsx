'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { UserCardSkeleton } from '@/components/skeletons/UserCardSkeleton';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollowActions, useIsFollowing } from '@/lib/contexts/FollowContext';

interface SuggestedUser {
    _id: string;
    username: string;
    displayName: string;
    avatar?: string;
    isFollowing: boolean;
    /** Why they were suggested, e.g. "Followed by @ana". */
    reason?: string;
}

/** Rows shown at once; the API sends a few spare to backfill after a follow. */
const VISIBLE_SUGGESTIONS = 3;

const SUGGESTED_CACHE_TTL_MS = 120000;
let suggestedCache: { userId: string; ts: number; data: SuggestedUser[] } | null = null;

export function WhoToFollow() {
    const { user } = useAuth();
    const { toggleFollow, setFollowStatus } = useFollowActions();
    const [users, setUsers] = useState<SuggestedUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Don't render if user is not logged in
    if (!user) {
        return null;
    }

    const filterSuggested = (list: SuggestedUser[]) => list.filter((u) => {
        if (!user?._id) return !u.isFollowing;
        if (u._id === user._id) return false;
        return !u.isFollowing;
    });

    const fetchSuggestedUsers = useCallback(async (opts?: { force?: boolean; signal?: AbortSignal }) => {
        try {
            setLoading(true);
            setError(null);

            const force = opts?.force === true;
            if (!force && user?._id && suggestedCache && suggestedCache.userId === user._id && Date.now() - suggestedCache.ts < SUGGESTED_CACHE_TTL_MS) {
                const filtered = filterSuggested(suggestedCache.data);
                setUsers(filtered);
                suggestedCache.data.forEach((u) => {
                    setFollowStatus(u._id, u.isFollowing || false);
                });
                setLoading(false);
                return;
            }

            const response = await fetch('/api/users/suggested', {
                credentials: 'include',
                signal: opts?.signal,
            });

            if (!response.ok) {
                throw new Error('Failed to fetch suggested users');
            }

            const data = await response.json();
            const list = data.users || [];
            const filtered = filterSuggested(list);
            setUsers(filtered);
            if (user?._id) {
                suggestedCache = { userId: user._id, ts: Date.now(), data: list };
            }

            // Initialize follow states in global context
            list.forEach((u: SuggestedUser) => {
                setFollowStatus(u._id, u.isFollowing || false);
            });
        } catch (err) {
            if ((err as any)?.name === 'AbortError') return;
            console.error('Error fetching suggested users:', err);
            setError('Unable to load suggestions.');
        } finally {
            setLoading(false);
        }
    }, [setFollowStatus]);

    useEffect(() => {
        const controller = new AbortController();
        if (user?._id && suggestedCache && suggestedCache.userId === user._id && Date.now() - suggestedCache.ts < SUGGESTED_CACHE_TTL_MS) {
            setUsers(filterSuggested(suggestedCache.data));
            setLoading(false);
        }
        fetchSuggestedUsers({ signal: controller.signal });
        return () => controller.abort();
    }, [fetchSuggestedUsers]);

    const getInitials = (name: string) => {
        if (!name) return '??';
        return name
            .split(' ')
            .map(n => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);
    };

    if (loading) {
        return <WhoToFollowSkeleton />;
    }

    if (error) {
        return (
            <Card className="bg-card border-border">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-foreground">Who to follow</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground text-center">
                    <p>{error}</p>
                    <button
                        className="text-primary text-sm font-medium hover:underline"
                        onClick={() => fetchSuggestedUsers({ force: true })}
                    >
                        Try again
                    </button>
                </CardContent>
            </Card>
        );
    }

    if (users.length === 0) {
        return null;
    }

    return (
        <Card className="bg-card border-border">
            <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">Who to follow</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                {users.slice(0, VISIBLE_SUGGESTIONS).map((suggestedUser, index) => (
                    <SuggestedRow
                        key={suggestedUser._id}
                        index={index}
                        user={suggestedUser}
                        onToggle={toggleFollow}
                        getInitials={getInitials}
                        removeSuggestion={(userId) => {
                            setUsers((prev) => prev.filter((u) => u._id !== userId));
                            if (suggestedCache) {
                                suggestedCache = {
                                    userId: suggestedCache.userId,
                                    ts: suggestedCache.ts,
                                    data: suggestedCache.data.filter((u) => u._id !== userId),
                                };
                            }
                        }}
                    />
                ))}
            </CardContent>
        </Card>
    );
}

function SuggestedRow({
    index,
    user,
    onToggle,
    getInitials,
    removeSuggestion,
}: {
    index: number;
    user: SuggestedUser;
    onToggle: (userId: string, username: string) => Promise<boolean>;
    getInitials: (name: string) => string;
    removeSuggestion: (userId: string) => void;
}) {
    const isFollowing = useIsFollowing(user._id);
    // Followed: slide the row away and close the gap, then drop it.
    const [leaving, setLeaving] = useState(false);

    const handleFollow = async () => {
        const wasFollowing = isFollowing;
        await onToggle(user._id, user.username);
        if (!wasFollowing) {
            setLeaving(true);
        }
    };

    return (
        <div
            className={cn(
                "stagger-item grid transition-[grid-template-rows,opacity,translate] duration-500 ease-out-expo",
                leaving ? "grid-rows-[0fr] opacity-0 translate-x-6" : "grid-rows-[1fr]"
            )}
            style={{ '--i': index } as React.CSSProperties}
            onTransitionEnd={(event) => {
                if (leaving && event.target === event.currentTarget && event.propertyName === 'grid-template-rows') {
                    removeSuggestion(user._id);
                }
            }}
        >
            <div className="min-h-0 overflow-hidden -m-1 p-1 flex items-center justify-between">
                <Link
                    href={`/profile/${user.username}`}
                    className="flex items-center gap-3 flex-1 min-w-0 group"
                >
                    <Avatar className="h-10 w-10 bg-primary/20 flex-shrink-0 transition-[scale] duration-500 ease-spring group-hover:scale-110">
                        <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                            {getInitials(user.displayName || user.username)}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                            {user.displayName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                            @{user.username}
                        </p>
                        {user.reason && (
                            <p className="text-[11px] text-muted-foreground/80 truncate">
                                {user.reason}
                            </p>
                        )}
                    </div>
                </Link>
                <Button
                    size="sm"
                    variant={isFollowing ? 'outline' : 'default'}
                    onClick={handleFollow}
                    className={
                        isFollowing
                            ? 'text-foreground border-border hover:bg-card/80 hover:text-foreground'
                            : 'bg-primary text-primary-foreground hover:bg-primary/90'
                    }
                >
                    {isFollowing ? 'Following' : 'Follow'}
                </Button>
            </div>
        </div>
    );
}

export function WhoToFollowSkeleton({ className }: { className?: string }) {
    return (
        <Card className={cn("bg-card border-border", className)}>
            <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">Who to follow</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                <UserCardSkeleton count={3} />
            </CardContent>
        </Card>
    );
}
