'use client';

import { SidebarLeft } from './SidebarLeft';
import { SidebarRight } from './SidebarRight';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileMenu } from './MobileMenu';

interface MainLayoutProps {
    children: React.ReactNode;
    rightSidebar?: React.ReactNode;
}

export function MainLayout({ children, rightSidebar }: MainLayoutProps) {
    return (
        <>
            <div className="min-h-screen bg-background flex justify-center">
                <div className="flex w-full sm:max-w-[1300px]">
                    {/* Left Sidebar - Hidden on mobile */}
                    <div className="hidden sm:flex flex-col w-[80px] xl:w-[275px] shrink-0">
                        <SidebarLeft />
                    </div>

                    {/* Center Feed - Full width on mobile, constrained on desktop */}
                    <main className="flex-1 w-full max-w-full sm:max-w-[600px] sm:border-r border-border min-h-screen overflow-x-hidden">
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
}
