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
