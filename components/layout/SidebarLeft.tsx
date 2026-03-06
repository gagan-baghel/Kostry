'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
    Home,
    Search,
    Bell,
    GitBranch,
    User,
    PlusCircle,
    Bookmark,
    LogOut,
    MoreHorizontal,
    LogIn
} from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from '@/lib/utils';

// PERFORMANCE: Wrap in React.memo to prevent re-renders when auth/pathname haven't changed
export const SidebarLeft = React.memo(function SidebarLeft() {
    const pathname = usePathname();
    const { user, logout, loading } = useAuth();
    const accountHref = user && (user.role === 'admin' || user.visibility === 'staff-private' || user.visibility === 'system')
        ? '/settings/profile'
        : user
            ? `/profile/${user.username}`
            : '/login';

    // PERFORMANCE: Memoize navItems to prevent recreation on every render
    const navItems = useMemo(() => [
        { label: 'Home', icon: Home, href: '/', requiresAuth: false },
        { label: 'Explore', icon: Search, href: '/explore', requiresAuth: false },
        { label: 'Notifications', icon: Bell, href: '/notifications', requiresAuth: true },
        { label: 'Bookmarks', icon: Bookmark, href: '/bookmarks', requiresAuth: true },
        { label: 'Dashboard', icon: GitBranch, href: '/dashboard/merge-requests', requiresAuth: true },
        { label: 'Profile', icon: User, href: accountHref, requiresAuth: true },
        { label: 'Login', icon: LogIn, href: '/login', requiresAuth: false, guestOnly: true },
    ], [accountHref]);

    // PERFORMANCE: Memoize visibleNavItems to prevent filtering on every render
    const visibleNavItems = useMemo(() => navItems.filter(item => {
        if (item.requiresAuth && !user) return false;
        if (item.guestOnly && user) return false;
        return true;
    }), [navItems, user]);

    // Show skeleton while loading to prevent flash of unauthenticated content
    if (loading) {
        return (
            <aside className="w-full flex flex-col h-screen sticky top-0 py-4 px-2 lg:px-4 border-r border-border overflow-y-auto scrollbar-hide">
                {/* Logo Skeleton */}
                <div className="mb-6 px-4">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-muted/50 animate-pulse" />
                        <div className="h-6 w-24 rounded bg-muted/50 animate-pulse hidden xl:block" />
                    </div>
                </div>

                {/* Nav Items Skeleton */}
                <nav className="flex-1 space-y-1">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="flex items-center gap-4 px-4 py-3">
                            <div className="h-6 w-6 rounded-full bg-muted/50 animate-pulse" />
                            <div className="h-5 w-20 rounded bg-muted/50 animate-pulse hidden xl:block" />
                        </div>
                    ))}
                </nav>
            </aside>
        );
    }

    return (
        <aside className="w-full flex flex-col h-screen sticky top-0 py-4 px-2 lg:px-4 border-r border-border overflow-y-auto scrollbar-hide">
            {/* Logo */}
            <Link href="/" className="mb-6 px-4" aria-label="Kostry home">
                <div className="flex items-center gap-2 group">
                    <Image
                        src="/icon.svg"
                        alt="Kostry logo"
                        width={32}
                        height={32}
                        className="h-8 w-8 object-contain group-hover:scale-110 transition-transform"
                        priority
                    />
                    <span className="text-2xl font-black logo-text hidden xl:block tracking-tighter">KOSTRY</span>
                </div>
            </Link>

            {/* Nav Items */}
            <nav className="flex-1 space-y-1">
                {visibleNavItems.map((item) => {
                    const isActive = pathname === item.href;
                    return (
                        <Link key={item.label} href={item.href} aria-label={item.label}>
                            <div className={cn(
                                "flex items-center gap-4 px-4 py-3 rounded-full transition-colors group",
                                isActive ? "bg-accent/10 border-accent/20" : "hover:bg-card/80"
                            )}>
                                <item.icon className={cn(
                                    "h-6 w-6 transition-colors",
                                    isActive ? "text-primary fill-primary/10" : "text-foreground group-hover:text-primary"
                                )} />
                                <span className={cn(
                                    "text-xl font-medium hidden xl:block",
                                    isActive ? "text-primary font-bold" : "text-foreground"
                                )}>
                                    {item.label}
                                </span>
                            </div>
                        </Link>
                    );
                })}

                {/* Create Button - Only show when logged in */}
                {user && (
                    <div className="mt-6 px-2">
                        <Button asChild className="w-full xl:rounded-full rounded-full xl:py-6 h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-lg shadow-lg shadow-primary/20 group overflow-hidden">
                            <Link href="/create" aria-label="Create story">
                                <PlusCircle className="h-6 w-6 xl:hidden" />
                                <span className="hidden xl:block">Create</span>
                            </Link>
                        </Button>
                    </div>
                )}
            </nav>

            {/* User Profile Dropdown */}
            {user && (
                <div className="mt-auto px-2">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <div className="flex items-center gap-3 p-3 rounded-full hover:bg-card/80 transition-colors w-fit xl:w-full cursor-pointer">
                                <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center border border-primary/30 shrink-0">
                                    <User className="h-5 w-5 text-primary" />
                                </div>
                                <div className="hidden xl:block overflow-hidden text-left">
                                    <p className="text-sm font-bold text-foreground truncate">{user.displayName}</p>
                                    <p className="text-xs text-muted-foreground truncate">@{user.username}</p>
                                </div>
                                <MoreHorizontal className="hidden xl:block h-4 w-4 ml-auto text-muted-foreground" />
                            </div>
                        </DropdownMenuTrigger>
                            <DropdownMenuContent className="w-56 mb-2" align="end" side="top">
                            <DropdownMenuItem asChild>
                                <Link href={accountHref}>
                                    <User className="mr-2 h-4 w-4" />
                                    <span>Profile</span>
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={() => {
                                    logout();
                                }}
                                className="text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
                            >
                                <LogOut className="mr-2 h-4 w-4" />
                                <span>Log out @{user.username}</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            )}
        </aside>
    );
});
