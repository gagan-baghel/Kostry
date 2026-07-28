import type { Metadata } from 'next';
import { headers } from 'next/headers';
import ExploreClient from '@/components/explore/ExploreClient';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Explore stories — Kostry',
    description:
        'Browse collaborative stories on Kostry and follow the branches readers have written. Pick a path, or write the next one yourself.',
    alternates: { canonical: '/explore' },
    openGraph: {
        title: 'Explore stories — Kostry',
        description:
            'Browse collaborative stories on Kostry and follow the branches readers have written.',
        url: '/explore',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Explore stories — Kostry',
        description:
            'Browse collaborative stories on Kostry and follow the branches readers have written.',
    },
};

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
            // Surface a degraded explore feed instead of silently rendering empty.
            console.error('fetchInitialExploreStories: stories API returned', response.status);
            return { stories: [], nextCursor: null };
        }

        const data = await response.json();
        return {
            stories: data.stories || [],
            nextCursor: data.pagination?.nextCursor || null,
        };
    } catch (error) {
        console.error('fetchInitialExploreStories failed:', error);
        return { stories: [], nextCursor: null };
    }
}

export default async function ExplorePage() {
    const { stories, nextCursor } = await fetchInitialExploreStories();

    return (
        <ExploreClient initialStories={stories} initialCursor={nextCursor} />
    );
}
