'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Home, Search, Bell, User, PlusCircle, LogIn } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { Glide } from '@/components/motion/client';

export function MobileBottomNav() {
    const pathname = usePathname();
    const { user, loading } = useAuth();
    const [isVisible, setIsVisible] = useState(true);
    const isMobile = useIsMobile();
    const lastScrollY = useRef(0);
    const ticking = useRef(false);
    const accountHref =
        user && (user.role === 'admin' || user.visibility === 'staff-private' || user.visibility === 'system')
            ? '/settings/profile'
            : user
              ? `/profile/${user.username}`
              : '/settings/profile';

    const navItems = useMemo(
        () => [
            { label: 'Home', icon: Home, href: '/', requiresAuth: false },
            { label: 'Explore', icon: Search, href: '/explore', requiresAuth: false },
            { label: 'Create', icon: PlusCircle, href: '/create', requiresAuth: true, isCenter: true },
            { label: 'Notifications', icon: Bell, href: '/notifications', requiresAuth: true },
            { label: 'Profile', icon: User, href: accountHref, requiresAuth: true },
        ],
        [accountHref],
    );

    useEffect(() => {
        if (!isMobile) return;

        const handleScroll = () => {
            if (!ticking.current) {
                window.requestAnimationFrame(() => {
                    const currentScrollY = window.scrollY;
                    const scrollDifference = currentScrollY - lastScrollY.current;

                    // Only hide/show if scrolled more than 10px to avoid jitter
                    if (Math.abs(scrollDifference) > 10) {
                        if (scrollDifference > 0 && currentScrollY > 100) {
                            // Scrolling down and not at the top - hide navbar
                            setIsVisible(false);
                        } else if (scrollDifference < 0) {
                            // Scrolling up - show navbar
                            setIsVisible(true);
                        }
                    }

                    // Always show navbar when at the top
                    if (currentScrollY < 100) {
                        setIsVisible(true);
                    }

                    lastScrollY.current = currentScrollY;
                    ticking.current = false;
                });

                ticking.current = true;
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            window.removeEventListener('scroll', handleScroll);
        };
    }, [isMobile]);

    if (!isMobile) {
        return null;
    }

    const renderNav = (signedIn: boolean, className?: string) => (
        <nav
            className={cn(
                'sm:hidden fixed bottom-0 left-0 right-0 z-[60] bg-background/85 backdrop-blur-xl border-t border-border safe-bottom transition-transform duration-500 ease-sheet',
                // Past its own height too: the raised Create button sits 1.5rem above the bar.
                !isVisible && 'translate-y-[calc(100%+2rem)]',
                className,
            )}
        >
            <div className="flex items-center justify-around h-16 px-2">
                {/* Signed out: Home, Explore and Login in Profile's place. */}
                {navItems
                    .filter((item) => signedIn || !item.requiresAuth || item.label === 'Profile')
                    .map((item) => {
                        // Special handling for Profile/Login
                        const asLogin = !signedIn && item.label === 'Profile';
                        const Icon = asLogin ? LogIn : item.icon;
                        const label = asLogin ? 'Login' : item.label;
                        const href = asLogin ? '/login' : item.href;
                        // Against the resolved href, so Login lights up on /login.
                        const isActive = pathname === href || (href !== '/' && pathname.startsWith(href));

                        return (
                            <Link
                                key={item.label}
                                href={href}
                                aria-label={label}
                                aria-current={isActive ? 'page' : undefined}
                                className={cn(
                                    'flex flex-col items-center justify-center flex-1 h-full relative group touch-target',
                                    item.isCenter && 'flex-initial px-2',
                                )}
                            >
                                {item.isCenter ? (
                                    // Center Create button - elevated and styled
                                    <div
                                        className={cn(
                                            'absolute -top-6 flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-[#ff8a4c] to-primary text-primary-foreground ring-4 ring-background shadow-lg inset-shadow-[0_1px_0_rgb(255_255_255/0.3)] transition-[scale,box-shadow] duration-500 ease-spring group-active:scale-90',
                                            isActive ? 'shadow-primary/50' : 'shadow-primary/30',
                                        )}
                                    >
                                        <Icon className="h-6 w-6 transition-[rotate] duration-500 ease-spring group-active:rotate-90" />
                                    </div>
                                ) : (
                                    <>
                                        {/* A light on the bar's edge and a pill behind the icon both
                                        glide, stretching like ink, to the tab you land on. */}
                                        {isActive && (
                                            <Glide
                                                group="mobile-nav-edge"
                                                stretch
                                                className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-6 rounded-b-full bg-primary shadow-[0_0_12px_rgb(255_107_53/0.8)]"
                                            />
                                        )}
                                        <span className="relative flex h-8 w-14 items-center justify-center">
                                            {isActive && (
                                                <Glide
                                                    group="mobile-nav"
                                                    stretch
                                                    className="absolute inset-0 rounded-full bg-primary/15 ring-1 ring-inset ring-primary/25"
                                                />
                                            )}
                                            {/* Press halo: every tab answers the touch. */}
                                            <span
                                                aria-hidden="true"
                                                className="absolute inset-0 rounded-full bg-foreground/10 opacity-0 scale-50 transition-[opacity,scale] duration-300 ease-out-expo group-active:opacity-100 group-active:scale-100"
                                            />
                                            <Icon
                                                className={cn(
                                                    'relative h-[22px] w-[22px] transition-[color,scale] duration-500 ease-spring group-active:scale-85',
                                                    isActive
                                                        ? 'text-primary fill-primary/20 animate-boing'
                                                        : 'text-muted-foreground',
                                                )}
                                            />
                                            {item.label === 'Notifications' &&
                                                !!user?.unreadNotifications &&
                                                !isActive && (
                                                    <span
                                                        aria-label="Unread notifications"
                                                        className="absolute right-3.5 top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background"
                                                    />
                                                )}
                                        </span>
                                        <span
                                            className={cn(
                                                'text-[10px] mt-0.5 transition-colors duration-300',
                                                isActive
                                                    ? 'text-primary font-semibold'
                                                    : 'text-muted-foreground font-medium',
                                            )}
                                        >
                                            {label}
                                        </span>
                                    </>
                                )}
                            </Link>
                        );
                    })}
            </div>
        </nav>
    );

    // Until the session check answers, render both bars and let the pre-paint
    // sign-in hint (globals.css) show the right one: no 3-item bar jumping to 5.
    if (loading && !user) {
        return (
            <>
                {renderNav(false, 'auth-out')}
                {renderNav(true, 'auth-in')}
            </>
        );
    }
    return renderNav(!!user);
}
