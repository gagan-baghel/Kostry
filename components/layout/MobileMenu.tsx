'use client';
//ham bug menu in mobile 
import { createContext, useContext, useState, ReactNode, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
    Menu,
    X,
    Search,
    User,
    Settings,
    LogOut,
    Shield,
    Key,
    FileText,
    Bookmark,
    Bell,
    GitBranch,
    Clock,
    Lock,
    Users,
    ChevronRight
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// Create context for menu state
interface MobileMenuContextType {
    isOpen: boolean;
    openMenu: () => void;
    closeMenu: () => void;
}

const MobileMenuContext = createContext<MobileMenuContextType | undefined>(undefined);

export function MobileMenuProvider({ children }: { children: ReactNode }) {
    const [isOpen, setIsOpen] = useState(false);

    const openMenu = useCallback(() => setIsOpen(true), []);
    const closeMenu = useCallback(() => setIsOpen(false), []);

    const value = useMemo(() => ({
        isOpen,
        openMenu,
        closeMenu,
    }), [isOpen, openMenu, closeMenu]);

    return (
        <MobileMenuContext.Provider value={value}>
            {children}
        </MobileMenuContext.Provider>
    );
}

export function useMobileMenu() {
    const context = useContext(MobileMenuContext);
    if (!context) {
        throw new Error('useMobileMenu must be used within MobileMenuProvider');
    }
    return context;
}

// Button component to trigger menu
export function MobileMenuButton() {
    const { openMenu } = useMobileMenu();

    return (
        <Button
            variant="ghost"
            size="icon"
            className="sm:hidden rounded-full h-8 w-8"
            onClick={openMenu}
            aria-label="Open menu"
        >
            <Menu className="h-6 w-6" />
        </Button>
    );
}

// Main menu overlay component
export function MobileMenu() {
    const { isOpen, closeMenu } = useMobileMenu();
    const [searchQuery, setSearchQuery] = useState('');
    const pathname = usePathname();
    const router = useRouter();
    const { user, logout, loading } = useAuth();

    // Close menu when route changes
    useEffect(() => {
        closeMenu();
    }, [pathname, closeMenu]);

    // PERFORMANCE: Memoize handleLogout to prevent recreation on every render
    const handleLogout = useCallback(() => {
        logout();
        closeMenu();
        router.push('/');
    }, [logout, closeMenu, router]);

    // PERFORMANCE: Memoize menuSections to prevent recreation on every render
    const menuSections = useMemo(() => [
        {
            title: 'Your account',
            items: [
                {
                    label: 'Accounts Centre',
                    icon: User,
                    href: '/settings/profile',
                    description: 'Password, security, personal details',
                    requiresAuth: true
                },
            ]
        },
        {
            title: 'How you use Kostry',
            items: [
                { label: 'Saved', icon: Bookmark, href: '/bookmarks', requiresAuth: true },
                { label: 'Notifications', icon: Bell, href: '/notifications', requiresAuth: true },
                { label: 'Dashboard', icon: GitBranch, href: '/dashboard/merge-requests', description: 'Merge requests', requiresAuth: true },
            ]
        },
        {
            title: 'Who can see your content',
            items: [
                { label: 'Account privacy', icon: Lock, href: '/settings/profile', description: 'Public', requiresAuth: true },
            ]
        },
        {
            title: 'More info and support',
            items: [
                { label: 'Privacy Policy', icon: Shield, href: '/privacy', requiresAuth: false },
                { label: 'Terms of Service', icon: FileText, href: '/terms', requiresAuth: false },
            ]
        }
    ], []);

    // Prevent flash of unauthenticated content while loading
    // For mobile menu, we just hide it during loading since it's typically opened on-demand
    if (!isOpen || loading) return null;

    return (
        <div
            className="sm:hidden fixed top-0 left-0 right-0 bottom-0 bg-background z-[9999] overflow-y-auto"
            style={{ pointerEvents: 'auto' }}
        >
            {/* Header */}
            <div className="sticky top-0 bg-background z-10 border-b border-border">
                <div className="flex items-center justify-between px-4 py-3">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-9 w-9"
                        onClick={closeMenu}
                    >
                        <X className="h-6 w-6" />
                    </Button>
                    <h1 className="text-lg font-bold text-foreground">Settings and activity</h1>
                    <div className="w-9" /> {/* Spacer for alignment */}
                </div>

                {/* Search Bar */}
                <div className="px-4 pb-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            type="text"
                            placeholder="Search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-10 bg-card border-none rounded-lg h-10 text-sm text-foreground placeholder:text-muted-foreground"
                        />
                    </div>
                </div>
            </div>

            {/* Menu Content */}
            <div className="px-4 py-4 space-y-6 pb-24">
                {menuSections.map((section, sectionIndex) => (
                    <div key={section.title}>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-0">
                            {section.title}
                        </h3>
                        <div className="space-y-0">
                            {section.items
                                .filter(item => !item.requiresAuth || user)
                                .map((item, itemIndex) => {
                                    const isActive = pathname === item.href;
                                    const isLast = itemIndex === section.items.filter(i => !i.requiresAuth || user).length - 1;

                                    return (
                                        <Link
                                            key={item.label}
                                            href={item.href}
                                            onClick={() => {
                                                // Only close manually if we are already on the page
                                                if (isActive) closeMenu();
                                            }}
                                            className={cn(
                                                "flex items-center justify-between py-3 transition-colors",
                                                !isLast && "border-b border-border/50",
                                                isActive && "text-primary"
                                            )}
                                        >
                                            <div className="flex items-center gap-3 flex-1">
                                                <div className="flex items-center justify-center w-8 h-8">
                                                    <item.icon className="h-5 w-5" />
                                                </div>
                                                <div className="flex-1">
                                                    <div className="text-sm font-medium text-foreground">
                                                        {item.label}
                                                    </div>
                                                    {item.description && (
                                                        <div className="text-xs text-muted-foreground mt-0.5">
                                                            {item.description}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <ChevronRight className="h-5 w-5 text-muted-foreground" />
                                        </Link>
                                    );
                                })}
                        </div>
                    </div>
                ))}

                {/* Logout Button */}
                {user && (
                    <div className="pt-4">
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-3 py-3 transition-colors text-destructive w-full"
                        >
                            <div className="flex items-center justify-center w-8 h-8">
                                <LogOut className="h-5 w-5" />
                            </div>
                            <span className="text-sm font-medium">Log out</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
