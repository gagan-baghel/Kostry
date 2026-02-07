import ExplorePageShell from '@/components/explore/ExplorePageShell';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/site';

async function getInitialStories() {
    const headerStore = await headers();
    const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
    const proto = headerStore.get('x-forwarded-proto') || 'http';
    const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
    const cookie = headerStore.get('cookie');

    try {
        const res = await fetch(`${baseUrl}/api/stories?sort=trending&limit=10`, {
            cache: 'no-store',
            headers: cookie ? { cookie } : undefined,
        });
        if (!res.ok) {
            return { stories: [], nextCursor: null };
        }
        const data = await res.json();
        return {
            stories: data.stories || [],
            nextCursor: data.pagination?.nextCursor || null,
        };
    } catch {
        return { stories: [], nextCursor: null };
    }
}

export default async function ExplorePage() {
    const initial = await getInitialStories();
    return (
        <ExplorePageShell initialStories={initial.stories} initialCursor={initial.nextCursor} />
    );
}
