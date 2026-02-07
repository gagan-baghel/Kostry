'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { NotificationSkeleton } from '@/components/skeletons/NotificationSkeleton';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Bell, Trash2, User, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';

interface Notification {
    _id: string;
    type: 'new_follower' | 'chapter_promoted' | 'merge_request_accepted' | 'merge_request_rejected' | 'chapter_liked' | 'comment_reply';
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
    };
}

interface NotificationsPageShellProps {
    initialNotifications?: Notification[];
    initialCursor?: string | null;
}

export default function NotificationsPageShell({ initialNotifications, initialCursor }: NotificationsPageShellProps) {
    const { user: currentUser } = useAuth();
    const router = useRouter();
    const [notifications, setNotifications] = useState<Notification[]>(() => initialNotifications || []);
    const [loading, setLoading] = useState(!initialNotifications);
    const [loadingMore, setLoadingMore] = useState(false);
    const [cursor, setCursor] = useState<string | null>(initialCursor || null);
    const [hasMore, setHasMore] = useState(Boolean(initialCursor));
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const didUseInitial = useRef(false);

    const fetchNotifications = useCallback(async (opts?: { append?: boolean; signal?: AbortSignal }) => {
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

            const response = await fetch(`/api/notifications?${params.toString()}`, {
                credentials: 'include',
                signal: opts?.signal,
            });

            if (response.ok) {
                const data = await response.json();
                setNotifications((prev) => isAppend ? [...prev, ...(data.notifications || [])] : (data.notifications || []));
                const next = data.pagination?.nextCursor || null;
                setCursor(next);
                setHasMore(Boolean(next));
            }
        } catch (error: any) {
            if (error?.name === 'AbortError') return;
            console.error('Failed to fetch notifications:', error);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [currentUser, cursor]);

    const clearNotifications = async () => {
        if (!currentUser) return;
        try {
            const response = await fetch('/api/notifications', {
                method: 'DELETE',
                credentials: 'include',
            });
            if (response.ok) {
                setNotifications([]);
                setCursor(null);
                setHasMore(false);
            }
        } catch (error) {
            console.error('Failed to clear notifications:', error);
        }
    };

    useEffect(() => {
        if (!currentUser) {
            setLoading(false);
            return;
        }
        if (!didUseInitial.current && initialNotifications) {
            didUseInitial.current = true;
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        fetchNotifications({ append: false, signal: controller.signal });
        return () => controller.abort();
    }, [currentUser, fetchNotifications, initialNotifications]);

    useEffect(() => {
        if (!sentinelRef.current || loading || loadingMore || !hasMore) return;
        const el = sentinelRef.current;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loadingMore) {
                    fetchNotifications({ append: true });
                }
            },
            { rootMargin: '200px' }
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
                    <Button asChild className="rounded-full px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
                        <Link href="/login">
                            Sign In
                        </Link>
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
                                title="Clear all"
                            >
                                <Trash2 className="h-4 w-4 sm:h-5 sm:w-5" />
                            </Button>
                        )}

                    </div>
                </header>

                {/* Notifications List */}
                <div className="flex-1">
                    {loading ? (
                        <div className="divide-y divide-border">
                            <NotificationSkeleton count={5} />
                        </div>
                    ) : notifications.length > 0 ? (
                        <div className="divide-y divide-border">
                            {notifications.map((notification) => {
                                const href = notification.type === 'new_follower' && notification.from?.username
                                    ? `/profile/${notification.from.username}`
                                    : notification.metadata?.storyId
                                        ? `/stories/${notification.metadata.storyId}`
                                        : undefined;

                                const content = (
                                    <div className="flex gap-4">
                                        <div className="mt-1">
                                            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                                                {notification.type === 'new_follower' && <User className="h-4 w-4 fill-current" />}
                                                {notification.type !== 'new_follower' && <Bell className="h-4 w-4" />}
                                            </div>
                                        </div>
                                        <div className="flex-1 space-y-1">
                                            <div className="flex items-center gap-2">
                                                <Avatar className="h-8 w-8 border border-border">
                                                    <AvatarImage src={notification.from?.avatar} />
                                                    <AvatarFallback className="bg-primary/10 text-primary font-bold">
                                                        {notification.from?.displayName?.charAt(0).toUpperCase() || 'N'}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div className="flex flex-wrap items-baseline gap-x-1">
                                                    {notification.type === 'new_follower' && notification.from ? (
                                                        <>
                                                            <span className="font-bold text-foreground">
                                                                {notification.from.displayName}
                                                            </span>
                                                            <span className="text-muted-foreground">
                                                                followed you
                                                            </span>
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
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                                            </p>
                                        </div>
                                    </div>
                                );

                                if (href) {
                                    return (
                                        <Link
                                            key={notification._id}
                                            href={href}
                                            className="block p-3 sm:p-4 hover:bg-card/50 transition-colors"
                                        >
                                            {content}
                                        </Link>
                                    );
                                }

                                return (
                                    <div
                                        key={notification._id}
                                        className="block p-3 sm:p-4 hover:bg-card/50 transition-colors"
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
                            <div className="h-16 w-16 rounded-full bg-card/50 flex items-center justify-center">
                                <Bell className="h-8 w-8 text-muted-foreground/50" />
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
