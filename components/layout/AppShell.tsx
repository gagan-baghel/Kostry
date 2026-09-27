'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { SidebarLeft } from './SidebarLeft';
import { SidebarRight } from './SidebarRight';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileMenu } from './MobileMenu';

/**
 * The app frame, mounted once in the root layout and kept across navigations.
 *
 * It used to be rendered by every page (via MainLayout), so each click threw
 * away both sidebars and the bottom nav and rebuilt them: the right sidebar
 * showed a skeleton and re-downloaded trending stories and suggested users on
 * every navigation. Now only the centre column changes.
 *
 * A page that needs its own right sidebar (the chapter reader, the editors)
 * still passes `rightSidebar` to MainLayout; it is portalled into the right
 * column here while the page is mounted, and the default sidebar is hidden —
 * hidden, not unmounted, so coming back does not refetch it.
 */

type SlotState = { container: HTMLElement | null; register: () => () => void };
const RightSlotContext = createContext<SlotState | null>(null);

// Routes whose page supplies its own right sidebar. Listed so the default one
// is hidden from the first paint instead of flashing until the page registers.
const CUSTOM_SIDEBAR_ROUTES = [/^\/stories\/[^/]+\/chapters\/[^/]+/, /^\/stories\/[^/]+\/contribute/, /^\/create/];

export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const mainRef = useRef<HTMLElement>(null);
    const [container, setContainer] = useState<HTMLElement | null>(null);
    const [customCount, setCustomCount] = useState(0);

    // Stable, so a registered slot does not re-register on every shell render.
    const register = useCallback(() => {
        setCustomCount((n) => n + 1);
        return () => setCustomCount((n) => n - 1);
    }, []);
    const slot = useMemo(() => ({ container, register }), [container, register]);

    // On desktop the centre column is the scroller, not the window, so Next's
    // scroll-to-top on navigation never reached it. Do it here.
    useEffect(() => {
        mainRef.current?.scrollTo({ top: 0 });
    }, [pathname]);

    const hideDefault = customCount > 0 || CUSTOM_SIDEBAR_ROUTES.some((re) => re.test(pathname));

    return (
        <RightSlotContext.Provider value={slot}>
            <div className="min-h-screen sm:h-screen sm:overflow-hidden bg-background flex justify-center">
                <div className="flex w-full sm:max-w-[1300px]">
                    {/* Left Sidebar - Hidden on mobile */}
                    <div className="hidden sm:flex flex-col w-[80px] xl:w-[275px] shrink-0">
                        <SidebarLeft />
                    </div>

                    {/* Center column - the only part that changes between pages.
                        page-stage: each page settles in as it is inserted. */}
                    <main
                        ref={mainRef}
                        className="page-stage flex-1 w-full min-w-0 sm:max-w-[600px] sm:border-r border-border min-h-screen sm:h-screen sm:overflow-y-auto overflow-x-clip custom-scrollbar pb-20 sm:pb-0"
                    >
                        {children}
                    </main>

                    {/* Right Sidebar - Hidden on mobile and tablet */}
                    <div className="hidden lg:flex flex-col w-[350px] shrink-0">
                        <div className={hideDefault ? 'hidden' : 'contents'}>
                            <SidebarRight />
                        </div>
                        <div ref={setContainer} className="contents" />
                    </div>
                </div>
            </div>

            <MobileBottomNav />
            <MobileMenu />
        </RightSlotContext.Provider>
    );
}

/** Renders `children` into the shell's right column while mounted. */
export function RightSidebarSlot({ children }: { children: React.ReactNode }) {
    const slot = useContext(RightSlotContext);
    const register = slot?.register;

    useEffect(() => register?.(), [register]);

    if (!slot?.container) return null;
    return createPortal(children, slot.container);
}
