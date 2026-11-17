'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Home, Search, Bell, GitBranch, User, PlusCircle, Bookmark, LogOut, MoreHorizontal, LogIn } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Glide } from '@/components/motion/client';

// PERFORMANCE: Wrap in React.memo to prevent re-renders when auth/pathname haven't changed
export const SidebarLeft = React.memo(function SidebarLeft() {
    const pathname = usePathname();
    const { user, logout, loading } = useAuth();
    const accountHref =
        user && (user.role === 'admin' || user.visibility === 'staff-private' || user.visibility === 'system')
            ? '/settings/profile'
            : user
              ? `/profile/${user.username}`
              : '/settings/profile';

    // PERFORMANCE: Memoize navItems to prevent recreation on every render
    const navItems = useMemo(
        () => [
            { label: 'Home', icon: Home, href: '/', requiresAuth: false },
            { label: 'Explore', icon: Search, href: '/explore', requiresAuth: false },
            { label: 'Notifications', icon: Bell, href: '/notifications', requiresAuth: true },
            { label: 'Bookmarks', icon: Bookmark, href: '/bookmarks', requiresAuth: true },
            { label: 'Dashboard', icon: GitBranch, href: '/dashboard/merge-requests', requiresAuth: true },
            { label: 'Profile', icon: User, href: accountHref, requiresAuth: true },
            { label: 'Login', icon: LogIn, href: '/login', requiresAuth: false, guestOnly: true },
        ],
        [accountHref],
    );

    const renderSidebar = (signedIn: boolean, className?: string) => (
        <aside
            className={cn(
                'w-full flex flex-col h-screen sticky top-0 py-4 px-2 lg:px-4 border-r border-border overflow-y-auto scrollbar-hide',
                className,
            )}
        >
            {/* Logo */}
            <Link href="/" className="mb-6 px-4" aria-label="Kostry home">
                <div className="flex items-center gap-2 group">
                    <Image
                        src="/icon.svg"
                        alt="Kostry logo"
                        width={32}
                        height={32}
                        className="h-8 w-8 object-contain animate-[spin-in_0.9s_var(--ease-bounce)_backwards] transition-[scale,rotate] duration-700 ease-spring group-hover:scale-110 group-hover:rotate-[60deg] group-active:scale-95"
                        priority
                    />
                    <span className="text-2xl font-black logo-text hidden xl:block tracking-tighter">KOSTRY</span>
                </div>
            </Link>

            {/* Nav Items */}
            <nav className="flex-1 space-y-1">
                {navItems
                    .filter((item) => (signedIn ? !item.guestOnly : !item.requiresAuth))
                    .map((item) => {
                        const isActive = pathname === item.href;
                        return (
                            <Link key={item.label} href={item.href} aria-label={item.label}>
                                <div
                                    className={cn(
                                        'relative isolate flex items-center gap-4 px-4 py-3 rounded-full transition-colors duration-300 group',
                                        !isActive && 'hover:bg-card/80',
                                    )}
                                >
                                    {/* Glides from the previous page's item to this one. */}
                                    {isActive && (
                                        <Glide
                                            group="sidebar-nav"
                                            className="absolute inset-0 -z-10 rounded-full bg-primary/10 ring-1 ring-inset ring-primary/20"
                                        />
                                    )}
                                    <item.icon
                                        className={cn(
                                            'h-6 w-6 transition-[color,scale,rotate] duration-500 ease-spring group-hover:scale-110 group-active:scale-90',
                                            isActive
                                                ? 'text-primary fill-primary/10'
                                                : 'text-foreground group-hover:text-primary',
                                        )}
                                    />
                                    {item.label === 'Notifications' && !!user?.unreadNotifications && !isActive && (
                                        <span
                                            aria-label="Unread notifications"
                                            className="absolute left-8 top-2.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background"
                                        />
                                    )}
                                    <span
                                        className={cn(
                                            'text-xl font-medium hidden xl:block',
                                            isActive ? 'text-primary font-bold' : 'text-foreground',
                                        )}
                                    >
                                        {item.label}
                                    </span>
                                </div>
                            </Link>
                        );
                    })}

                {/* Create Button - Only show when logged in */}
                {signedIn && (
                    <div className="mt-6 px-2">
                        <Button
                            asChild
                            className="sheen w-full xl:rounded-full rounded-full xl:py-6 h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-lg shadow-lg shadow-primary/20 hover:shadow-primary/40 group overflow-hidden"
                        >
                            <Link href="/create" aria-label="Create story">
                                <PlusCircle className="h-6 w-6 xl:hidden transition-[rotate] duration-500 ease-spring group-hover:rotate-90" />
                                <span className="hidden xl:block">Create</span>
                            </Link>
                        </Button>
                    </div>
                )}
            </nav>

            {/* User Profile Dropdown (a same-size placeholder until the session check answers) */}
            {signedIn && !user && (
                <div className="mt-auto px-2">
                    <div className="flex items-center gap-3 p-3 w-fit xl:w-full">
                        <div className="h-10 w-10 rounded-full bg-muted/50 shimmer shrink-0" />
                        <div className="hidden xl:block space-y-1.5">
                            <div className="h-3.5 w-24 rounded bg-muted/50 shimmer" />
                            <div className="h-3 w-16 rounded bg-muted/50 shimmer" />
                        </div>
                    </div>
                </div>
            )}
            {signedIn && user && (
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

    // Until the session check answers, render both sidebars and let the
    // pre-paint sign-in hint (globals.css) show the right one. The old
    // skeleton-for-everyone flashed even for signed-out visitors.
    if (loading && !user) {
        return (
            <>
                {renderSidebar(false, 'auth-out')}
                {renderSidebar(true, 'auth-in')}
            </>
        );
    }
    return renderSidebar(!!user);
});
