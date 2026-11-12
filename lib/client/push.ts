import { base64UrlToBytes, toBufferSource } from '@/lib/auth/encoding';

export type PushState = 'unavailable' | 'blocked' | 'off' | 'on';

function supported() {
    // iOS only exposes PushManager once the site is added to the Home Screen.
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function serverKey(): Promise<string | null> {
    try {
        const response = await fetch('/api/push');
        return response.ok ? (await response.json()).publicKey ?? null : null;
    } catch {
        return null;
    }
}

async function currentSubscription() {
    const registration = await navigator.serviceWorker.getRegistration('/');
    return (await registration?.pushManager.getSubscription()) ?? null;
}

function save(endpoint: string) {
    return fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ endpoint }),
    });
}

/** Where this browser stands. Also re-binds an existing subscription to whoever is signed in now. */
export async function getPushState(): Promise<PushState> {
    if (!supported() || !(await serverKey())) return 'unavailable';
    if (Notification.permission === 'denied') return 'blocked';
    const subscription = await currentSubscription();
    if (!subscription) return 'off';
    await save(subscription.endpoint).catch(() => undefined);
    return 'on';
}

export async function enablePush(): Promise<PushState> {
    const publicKey = await serverKey();
    if (!supported() || !publicKey) return 'unavailable';
    if ((await Notification.requestPermission()) !== 'granted') {
        return Notification.permission === 'denied' ? 'blocked' : 'off';
    }
    // Production registers the worker on load; this covers a first visit and dev.
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: toBufferSource(base64UrlToBytes(publicKey)),
    });
    const response = await save(subscription.endpoint);
    if (!response.ok) {
        await subscription.unsubscribe();
        return 'off';
    }
    return 'on';
}

/** `keepServerRow` on logout: the session is already gone, and the server prunes the dead endpoint on its next send. */
export async function disablePush(keepServerRow = false): Promise<PushState> {
    if (!supported()) return 'unavailable';
    const subscription = await currentSubscription();
    if (subscription) {
        if (!keepServerRow) {
            await fetch(`/api/push?endpoint=${encodeURIComponent(subscription.endpoint)}`, {
                method: 'DELETE',
                credentials: 'include',
            }).catch(() => undefined);
        }
        await subscription.unsubscribe();
    }
    return 'off';
}
