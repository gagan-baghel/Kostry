import { useEffect, useState } from 'react';

const DEFAULT_BREAKPOINT = 640; // Tailwind 'sm' breakpoint

export function useIsMobile(breakpoint = DEFAULT_BREAKPOINT) {
    const [isMobile, setIsMobile] = useState(() => {
        if (typeof window === 'undefined') return true;
        return window.matchMedia(`(max-width: ${breakpoint - 1}px)`).matches;
    });

    useEffect(() => {
        const mediaQuery = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
        const handleChange = (event: MediaQueryListEvent) => {
            setIsMobile(event.matches);
        };

        setIsMobile(mediaQuery.matches);

        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener('change', handleChange);
            return () => mediaQuery.removeEventListener('change', handleChange);
        }

        mediaQuery.addListener(handleChange);
        return () => mediaQuery.removeListener(handleChange);
    }, [breakpoint]);

    return isMobile;
}
