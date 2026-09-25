import { useEffect } from 'react';

/**
 * Hook to track read events atomically with session-based deduplication
 * 
 * @param targetType - Type of content being read ('story' or 'chapter')
 * @param targetId - ID of the story or chapter
 * @param enabled - Whether tracking is enabled (default: true)
 */
export function useReadTracking(
    targetType: 'story' | 'chapter' | null,
    targetId: string | null,
    enabled: boolean = true,
    onTracked?: (reads?: number) => void
) {
    useEffect(() => {
        if (!enabled || !targetType || !targetId) {
            return;
        }

        const sessionKey = `read:${targetType}:${targetId}`;

        if (typeof window !== 'undefined') {
            const alreadyTracked = window.sessionStorage.getItem(sessionKey);
            if (alreadyTracked) {
                return;
            }
            window.sessionStorage.setItem(sessionKey, '1');
        }

        // Track the read asynchronously (fire and forget)
        const trackRead = async () => {
            try {
                const response = await fetch('/api/reads', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        targetType,
                        targetId,
                    }),
                });

                if (!response.ok) {
                    if (typeof window !== 'undefined') {
                        window.sessionStorage.removeItem(sessionKey);
                    }
                    return;
                }

                if (onTracked) {
                    const data = await response.json().catch(() => null);
                    if (data && typeof data.reads === 'number') {
                        onTracked(data.reads);
                    } else {
                        onTracked(undefined);
                    }
                }
            } catch {
                // Silently fail - don't block UI
                if (typeof window !== 'undefined') {
                    window.sessionStorage.removeItem(sessionKey);
                }
            }
        };

        // Small delay to ensure component is mounted and stable
        const timeoutId = setTimeout(trackRead, 100);

        return () => clearTimeout(timeoutId);
    }, [targetType, targetId, enabled, onTracked]);
}

const DWELL_MS = 30_000;

/**
 * Report a chapter as actually read once it has been on screen for 30s —
 * Medium's definition of a read, as opposed to an open. Time in a background
 * tab doesn't count. Once per chapter per session; the server only uses it
 * for recommendations, so it is only worth sending for signed-in readers.
 */
export function useDwellTracking(chapterId: string | null, enabled: boolean = true) {
    useEffect(() => {
        if (!enabled || !chapterId || typeof window === 'undefined') return;
        const sessionKey = `dwell:chapter:${chapterId}`;
        if (window.sessionStorage.getItem(sessionKey)) return;

        let visibleMs = 0;
        let visibleSince: number | null = document.visibilityState === 'visible' ? Date.now() : null;

        const onVisibility = () => {
            if (document.visibilityState === 'visible') {
                visibleSince = Date.now();
            } else if (visibleSince !== null) {
                visibleMs += Date.now() - visibleSince;
                visibleSince = null;
            }
        };

        const timer = setInterval(() => {
            const total = visibleMs + (visibleSince !== null ? Date.now() - visibleSince : 0);
            if (total < DWELL_MS) return;
            clearInterval(timer);
            window.sessionStorage.setItem(sessionKey, '1');
            fetch('/api/reads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                keepalive: true,
                body: JSON.stringify({ targetType: 'chapter', targetId: chapterId, event: 'dwell' }),
            }).catch(() => window.sessionStorage.removeItem(sessionKey));
        }, 5_000);

        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [chapterId, enabled]);
}
