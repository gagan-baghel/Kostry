import { useEffect, useRef } from 'react';
import { withCsrf } from '@/lib/utils/csrf';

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
    enabled: boolean = true
) {
    const hasTracked = useRef(false);
    const lastTrackedId = useRef<string | null>(null);

    useEffect(() => {
        if (!enabled || !targetType || !targetId) {
            return;
        }

        // Check if already tracked in this session
        const trackingKey = `read_${targetType}_${targetId}`;
        const alreadyTracked = sessionStorage.getItem(trackingKey) === 'true';

        // Reset hasTracked only if we're tracking a different target
        if (lastTrackedId.current !== targetId) {
            hasTracked.current = alreadyTracked; // Initialize from sessionStorage
            lastTrackedId.current = targetId;
        }

        // If already tracked (either in this component lifecycle or from sessionStorage), skip
        if (hasTracked.current || alreadyTracked) {
            hasTracked.current = true;
            return;
        }

        // Mark as tracked immediately to prevent duplicate calls
        hasTracked.current = true;
        sessionStorage.setItem(trackingKey, 'true');

        // Track the read asynchronously (fire and forget)
        const trackRead = async () => {
            try {
                const response = await fetch('/api/reads', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...withCsrf(),
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        targetType,
                        targetId,
                    }),
                });

                if (!response.ok) {
                    // If tracking failed, remove the session marker so it can be retried
                    sessionStorage.removeItem(trackingKey);
                    hasTracked.current = false;
                }
            } catch {
                // Silently fail - don't block UI
                // Remove session marker to allow retry
                sessionStorage.removeItem(trackingKey);
                hasTracked.current = false;
            }
        };

        // Small delay to ensure component is mounted and stable
        const timeoutId = setTimeout(trackRead, 100);

        return () => clearTimeout(timeoutId);
    }, [targetType, targetId, enabled]);
}
