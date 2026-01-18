'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { SidebarLeft } from './SidebarLeft';
import { SidebarRight } from './SidebarRight';

// PERFORMANCE: Dynamic imports for mobile-only components to reduce bundle for desktop users
const MobileBottomNav = dynamic(() => import('./MobileBottomNav').then(m => ({ default: m.MobileBottomNav })), { ssr: false });
const MobileMenu = dynamic(() => import('./MobileMenu').then(m => ({ default: m.MobileMenu })), { ssr: false });

interface MainLayoutProps {
    children: React.ReactNode;
    rightSidebar?: React.ReactNode;
}

// PERFORMANCE: Wrap in React.memo to prevent re-renders when props haven't changed
// This prevents the entire layout from re-rendering when only content changes
const MainLayoutComponent = ({ children, rightSidebar }: MainLayoutProps) => {
    return (
        <>
            <div className="min-h-screen sm:h-screen sm:overflow-hidden bg-background flex justify-center">
                <div className="flex w-full sm:max-w-[1300px]">
                    {/* Left Sidebar - Hidden on mobile */}
                    <div className="hidden sm:flex flex-col w-[80px] xl:w-[275px] shrink-0">
                        <SidebarLeft />
                    </div>

                    {/* Center Feed - Full width on mobile, constrained on desktop */}
                    <main className="flex-1 w-full min-w-0 sm:max-w-[600px] sm:border-r border-border min-h-screen sm:h-screen overflow-y-auto overflow-x-hidden custom-scrollbar pb-20 sm:pb-0">
                        {children}
                    </main>

                    {/* Right Sidebar - Hidden on mobile and tablet */}
                    <div className="hidden lg:flex flex-col w-[350px] shrink-0">
                        {rightSidebar || <SidebarRight />}
                    </div>
                </div>
            </div>

            {/* Mobile Bottom Navigation - Only visible on mobile */}
            <MobileBottomNav />

            {/* Mobile Menu - Rendered at root level for proper z-index */}
            <MobileMenu />
        </>
    );
};

// PERFORMANCE: Export memoized version
export const MainLayout = React.memo(MainLayoutComponent);
