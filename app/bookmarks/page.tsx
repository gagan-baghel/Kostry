import BookmarksPageShell from '@/components/bookmarks/BookmarksPageShell';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function getInitialBookmarks() {
    const headerStore = await headers();
    const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
    const proto = headerStore.get('x-forwarded-proto') || 'http';
    const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
    const cookie = headerStore.get('cookie');

    if (!cookie) {
        return { bookmarks: [], nextCursor: null };
    }

    try {
        const res = await fetch(`${baseUrl}/api/bookmarks?limit=10`, {
            cache: 'no-store',
            headers: { cookie },
        });
        if (!res.ok) {
            return { bookmarks: [], nextCursor: null };
        }
        const data = await res.json();
        return {
            bookmarks: data.bookmarks || [],
            nextCursor: data.pagination?.nextCursor || null,
        };
    } catch {
        return { bookmarks: [], nextCursor: null };
    }
}

export default async function BookmarksPage() {
    const initial = await getInitialBookmarks();
    return (
        <BookmarksPageShell
            initialBookmarks={initial.bookmarks}
            initialCursor={initial.nextCursor}
        />
    );
}
