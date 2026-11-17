export async function clearLocalAccountData(userId?: string) {
    if (typeof window === 'undefined') return;
    const clearStorage = () => {
        try {
            if (userId) {
                const prefix = `kostry:draft:${userId}:`;
                for (const key of Object.keys(window.localStorage)) {
                    if (key.startsWith(prefix)) window.localStorage.removeItem(key);
                }
            }
            for (const key of Object.keys(window.sessionStorage)) {
                if (key.startsWith('read:') || key.startsWith('dwell:')) window.sessionStorage.removeItem(key);
            }
        } catch {
            return;
        }
    };
    clearStorage();
    // This device must stop buzzing for an account that just signed out.
    await import('@/lib/client/push').then(({ disablePush }) => disablePush(true)).catch(() => undefined);
    try {
        if ('caches' in window) {
            const keys = await window.caches.keys();
            await Promise.all(
                keys.filter((key) => key.startsWith('kostry-pages-')).map((key) => window.caches.delete(key)),
            );
        }
    } catch {
        return;
    }
}
