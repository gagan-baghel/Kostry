import { RightSidebarSlot } from './AppShell';

interface MainLayoutProps {
    children: React.ReactNode;
    rightSidebar?: React.ReactNode;
}

/**
 * The frame itself (sidebars, bottom nav) lives in AppShell, mounted once in
 * the root layout so it survives navigation. This only forwards a page's own
 * right sidebar into it; pages keep using it exactly as before.
 */
export function MainLayout({ children, rightSidebar }: MainLayoutProps) {
    return (
        <>
            {rightSidebar && <RightSidebarSlot>{rightSidebar}</RightSidebarSlot>}
            {children}
        </>
    );
}
