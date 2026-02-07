import NotificationsPageShell from '@/components/notifications/NotificationsPageShell';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function getInitialNotifications() {
    const headerStore = await headers();
    const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
    const proto = headerStore.get('x-forwarded-proto') || 'http';
    const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
    const cookie = headerStore.get('cookie');

    if (!cookie) {
        return { notifications: [], nextCursor: null };
    }

    try {
        const res = await fetch(`${baseUrl}/api/notifications?limit=10`, {
            cache: 'no-store',
            headers: { cookie },
        });
        if (!res.ok) {
            return { notifications: [], nextCursor: null };
        }
        const data = await res.json();
        return {
            notifications: data.notifications || [],
            nextCursor: data.pagination?.nextCursor || null,
        };
    } catch {
        return { notifications: [], nextCursor: null };
    }
}

export default async function NotificationsPage() {
    const initial = await getInitialNotifications();
    return (
        <NotificationsPageShell
            initialNotifications={initial.notifications}
            initialCursor={initial.nextCursor}
        />
    );
}
