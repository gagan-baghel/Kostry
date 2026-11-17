'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { NotificationSkeleton } from '@/components/skeletons/NotificationSkeleton';
import { useAuth } from '@/lib/contexts/AuthContext';
import { PushToggle } from '@/components/notifications/PushToggle';
import { Bell, Trash2, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { apiFetch } from '@/lib/client/api';

interface Notification {
    _id: string;
    type: string;
    from?: {
        _id: string;
        username: string;
        displayName: string;
        avatar?: string;
        isFollowing?: boolean;
    };
    read: boolean;
    createdAt: string;
    title?: string;
    message?: string;
    metadata?: {
        storyId?: string;
        chapterId?: string;
        storySlug?: string;
        chapterSlug?: string;
    };
}

export default function NotificationsPage() {
    const { user: currentUser, loading: authLoading, refreshUser } = useAuth();
    const currentUserId = currentUser?._id;
    const router = useRouter();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [cursor, setCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(true);
    const sentinelRef = useRef<HTMLDivElement | null>(null);

    const fetchNotifications = useCallback(
        async (opts?: { append?: boolean }) => {
            if (!currentUser) return;
            try {
                const isAppend = opts?.append === true;
                if (isAppend) {
                    setLoadingMore(true);
                } else {
                    setLoading(true);
                    setNotifications([]);
                    setCursor(null);
                    setHasMore(true);
                }
                const params = new URLSearchParams();
                params.append('limit', '10');
                if (isAppend && cursor) params.append('cursor', cursor);

                const data = await apiFetch<{
                    notifications?: Notification[];
                    pagination?: { nextCursor?: string | null };
                }>(`/api/notifications?${params.toString()}`);
                setNotifications((prev) =>
                    isAppend ? [...prev, ...(data.notifications || [])] : data.notifications || [],
                );
                const next = data.pagination?.nextCursor || null;
                setCursor(next);
                setHasMore(Boolean(next));
                // The server just marked everything read: clear the nav badge.
                if (!isAppend && currentUser.unreadNotifications) refreshUser();
            } catch (error) {
                console.error('Failed to fetch notifications:', error);
            } finally {
                setLoading(false);
                setLoadingMore(false);
            }
        },
        [currentUser, cursor, refreshUser],
    );

    const clearNotifications = async () => {
        if (!currentUser) return;
        try {
            await apiFetch('/api/notifications', { method: 'DELETE' });
            setNotifications([]);
            setCursor(null);
            setHasMore(false);
        } catch (error) {
            console.error('Failed to clear notifications:', error);
        }
    };

    useEffect(() => {
        if (currentUser) {
            fetchNotifications({ append: false });
        } else if (!authLoading) {
            // Only once the session check has answered: before that, "no user"
            // just means "not known yet", and showing the sign-in prompt flashed it.
            setLoading(false);
        }
        // By id, not object: refreshUser() above replaces the user object, and
        // refetching on that would loop.
    }, [currentUserId, authLoading]);

    useEffect(() => {
        if (!sentinelRef.current || loading || loadingMore || !hasMore) return;
        const el = sentinelRef.current;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loadingMore) {
                    fetchNotifications({ append: true });
                }
            },
            { rootMargin: '200px' },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasMore, loading, loadingMore, cursor, fetchNotifications]);

    if (!currentUser && !loading) {
        return (
            <MainLayout>
                <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center space-y-4">
                    <div className="h-20 w-20 rounded-full bg-card flex items-center justify-center mb-4">
                        <Bell className="h-10 w-10 text-muted-foreground" />
                    </div>
                    <h2 className="text-2xl font-bold text-foreground">Sign in to see notifications</h2>
                    <p className="text-muted-foreground max-w-sm">
                        Join the community to get updates on your stories and when people follow you.
                    </p>
                    <Button
                        asChild
                        className="rounded-full px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold"
                    >
                        <Link href="/login">Continue with Google</Link>
                    </Button>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-4 py-2 sm:py-3">
                    <div className="flex items-center gap-4 sm:gap-6">
                        {/* Back Button - only on desktop */}
                        <Button
                            variant="ghost"
                            size="icon"
                            className="hidden sm:flex rounded-full h-8 w-8 sm:h-9 sm:w-9 xl:hidden"
                            onClick={() => router.back()}
                            aria-label="Go back"
                        >
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Button>

                        <h1 className="text-lg sm:text-xl font-bold text-foreground">Notifications</h1>
                    </div>

                    <div className="flex items-center gap-2">
                        {notifications.length > 0 && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-9 w-9 sm:h-10 sm:w-10"
                                onClick={clearNotifications}
                                aria-label="Clear all notifications"
                                title="Clear all"
                            >
                                <Trash2 className="h-4 w-4 sm:h-5 sm:w-5" />
                            </Button>
                        )}
                    </div>
                </header>

                <PushToggle />

                {/* Notifications List */}
                <div className="flex-1">
                    {loading ? (
                        <div className="divide-y divide-border">
                            <NotificationSkeleton count={5} />
                        </div>
                    ) : notifications.length > 0 ? (
                        <div className="divide-y divide-border">
                            {notifications.map((notification, index) => {
                                const cascade = { '--i': index % 10 } as React.CSSProperties;
                                const storyRef = notification.metadata?.storySlug || notification.metadata?.storyId;
                                const chapterRef =
                                    notification.metadata?.chapterSlug || notification.metadata?.chapterId;
                                const href =
                                    notification.type === 'new_follower' && notification.from?.username
                                        ? `/profile/${notification.from.username}`
                                        : notification.type === 'merge_request_received'
                                          ? '/dashboard/merge-requests'
                                          : chapterRef && storyRef
                                            ? `/stories/${storyRef}/chapters/${chapterRef}`
                                            : storyRef
                                              ? `/stories/${storyRef}`
                                              : undefined;

                                const content = (
                                    <div className="flex gap-4">
                                        <div className="mt-1">
                                            {notification.from ? (
                                                <Avatar className="h-8 w-8 border border-border">
                                                    <AvatarImage src={notification.from?.avatar} />
                                                    <AvatarFallback className="bg-primary/10 text-primary font-bold">
                                                        {notification.from?.displayName?.charAt(0).toUpperCase() || 'N'}
                                                    </AvatarFallback>
                                                </Avatar>
                                            ) : (
                                                <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                                                    <Bell className="h-4 w-4" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 space-y-1">
                                            <div className="flex flex-wrap items-baseline gap-x-1">
                                                {notification.type === 'new_follower' && notification.from ? (
                                                    <>
                                                        <span className="font-bold text-foreground">
                                                            {notification.from.displayName}
                                                        </span>
                                                        <span className="text-muted-foreground">followed you</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="font-bold text-foreground">
                                                            {notification.title || 'Notification'}
                                                        </span>
                                                        {notification.message && (
                                                            <span className="text-muted-foreground">
                                                                {notification.message}
                                                            </span>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                {formatDistanceToNow(new Date(notification.createdAt), {
                                                    addSuffix: true,
                                                })}
                                            </p>
                                        </div>
                                    </div>
                                );

                                if (href) {
                                    return (
                                        <Link
                                            key={notification._id}
                                            href={href}
                                            style={cascade}
                                            className={`stagger-item block p-3 sm:p-4 hover:bg-card/50 transition-colors ${notification.read ? '' : 'bg-primary/5'}`}
                                        >
                                            {content}
                                        </Link>
                                    );
                                }

                                return (
                                    <div
                                        key={notification._id}
                                        style={cascade}
                                        className={`stagger-item block p-3 sm:p-4 hover:bg-card/50 transition-colors ${notification.read ? '' : 'bg-primary/5'}`}
                                    >
                                        {content}
                                    </div>
                                );
                            })}
                            {loadingMore && (
                                <div className="divide-y divide-border">
                                    <NotificationSkeleton count={3} />
                                </div>
                            )}
                            {hasMore && <div ref={sentinelRef} className="h-6" />}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center p-12 text-center space-y-3">
                            <div className="h-16 w-16 rounded-full bg-card/50 flex items-center justify-center animate-[pop_0.7s_var(--ease-bounce)_backwards]">
                                <Bell className="h-8 w-8 text-muted-foreground/50 origin-top animate-[bell-ring_1.2s_var(--ease-out-expo)_0.4s_backwards]" />
                            </div>
                            <h3 className="text-lg font-bold text-foreground">No notifications yet</h3>
                            <p className="text-muted-foreground max-w-xs">
                                When you get notifications, they'll show up here.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}
