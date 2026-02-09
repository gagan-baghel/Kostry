import { headers } from 'next/headers';
import ExploreClient from '@/components/explore/ExploreClient';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function fetchInitialExploreStories() {
    try {
        const headerList = await headers();
        const host = headerList.get('host');
        const proto = headerList.get('x-forwarded-proto') || 'http';
        const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
        const cookie = headerList.get('cookie') || '';

        const params = new URLSearchParams({
            sort: 'trending',
            limit: '10',
        });

        const response = await fetch(`${baseUrl}/api/stories?${params.toString()}`, {
            headers: cookie ? { cookie } : undefined,
            cache: 'no-store',
        });

        if (!response.ok) {
            return { stories: [], nextCursor: null };
        }

        const data = await response.json();
        return {
            stories: data.stories || [],
            nextCursor: data.pagination?.nextCursor || null,
        };
    } catch {
        return { stories: [], nextCursor: null };
    }
}

export default async function ExplorePage() {
    const { stories, nextCursor } = await fetchInitialExploreStories();

    return (
        <ExploreClient initialStories={stories} initialCursor={nextCursor} />
    );
}
