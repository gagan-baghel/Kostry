'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
    Home,
    Search,
    Bell,
    User,
    PlusCircle,
    LogIn
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-is-mobile';

export function MobileBottomNav() {
    const pathname = usePathname();
    const { user, loading } = useAuth();
    const [isVisible, setIsVisible] = useState(true);
    const isMobile = useIsMobile();
    const lastScrollY = useRef(0);
    const ticking = useRef(false);
    const accountHref = user && (user.role === 'admin' || user.visibility === 'staff-private' || user.visibility === 'system')
        ? '/settings/profile'
        : user
            ? `/profile/${user.username}`
            : '/settings/profile';

    const navItems = useMemo(() => ([
        { label: 'Home', icon: Home, href: '/', requiresAuth: false },
        { label: 'Explore', icon: Search, href: '/explore', requiresAuth: false },
        { label: 'Create', icon: PlusCircle, href: '/create', requiresAuth: true, isCenter: true },
        { label: 'Notifications', icon: Bell, href: '/notifications', requiresAuth: true },
        { label: 'Profile', icon: User, href: accountHref, requiresAuth: true },
    ]), [accountHref]);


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
                "sm:hidden fixed bottom-0 left-0 right-0 z-[60] bg-background border-t border-border safe-bottom transition-transform duration-300 ease-in-out",
                !isVisible && "translate-y-full",
                className
            )}
        >
            <div className="flex items-center justify-around h-16 px-2">
                {/* Signed out: Home, Explore and Login in Profile's place. */}
                {navItems.filter((item) => signedIn || !item.requiresAuth || item.label === 'Profile').map((item) => {
                    const isActive = pathname === item.href ||
                        (item.href !== '/' && pathname.startsWith(item.href));

                    // Special handling for Profile/Login
                    const asLogin = !signedIn && item.label === 'Profile';
                    const Icon = asLogin ? LogIn : item.icon;
                    const label = asLogin ? 'Login' : item.label;
                    const href = asLogin ? '/login' : item.href;

                    return (
                        <Link
                            key={item.label}
                            href={href}
                            aria-label={label}
                            className={cn(
                                "flex flex-col items-center justify-center flex-1 h-full transition-colors relative group touch-target",
                                item.isCenter && "flex-initial"
                            )}
                        >
                            {item.isCenter ? (
                                // Center Create button - elevated and styled
                                <div className={cn(
                                    "absolute -top-6 flex items-center justify-center w-14 h-14 rounded-full transition-all shadow-lg",
                                    isActive
                                        ? "bg-primary text-primary-foreground shadow-primary/30"
                                        : "bg-primary text-primary-foreground shadow-primary/20 hover:shadow-primary/40"
                                )}>
                                    <Icon className="h-6 w-6" />
                                </div>
                            ) : (
                                <>
                                    <Icon className={cn(
                                        "h-6 w-6 transition-colors",
                                        isActive ? "text-primary" : "text-muted-foreground"
                                    )} />
                                    <span className={cn(
                                        "text-[10px] mt-1 font-medium transition-colors",
                                        isActive ? "text-primary" : "text-muted-foreground"
                                    )}>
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
