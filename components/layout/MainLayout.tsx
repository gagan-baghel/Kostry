'use client';

import { SidebarLeft } from './SidebarLeft';
import { SidebarRight } from './SidebarRight';

interface MainLayoutProps {
    children: React.ReactNode;
    rightSidebar?: React.ReactNode;
}

export function MainLayout({ children, rightSidebar }: MainLayoutProps) {
    return (
        <div className="min-h-screen bg-background flex justify-center">
            <div className="flex w-full max-w-[1300px]">
                {/* Left Sidebar */}
                <div className="hidden sm:flex flex-col w-[80px] xl:w-[275px] shrink-0">
                    <SidebarLeft />
                </div>

                {/* Center Feed */}
                <main className="flex-1 max-w-[600px] border-r border-border min-h-screen">
                    {children}
                </main>

                {/* Right Sidebar */}
                <div className="hidden lg:flex flex-col w-[350px] shrink-0">
                    {rightSidebar || <SidebarRight />}
                </div>
            </div>
        </div>
    );
}
