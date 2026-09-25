import type { Metadata } from 'next';
import ExploreClient from '@/components/explore/ExploreClient';
import { DEFAULT_OG_IMAGE } from '@/lib/site';
import { getTrendingFeedPage } from '@/lib/services/StoryQueryService';

// Cached like the home feed; see app/page.tsx.
export const revalidate = 60;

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
        siteName: 'Kostry',
        images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Explore stories — Kostry',
        description:
            'Browse collaborative stories on Kostry and follow the branches readers have written.',
    },
};

export default async function ExplorePage() {
    const { stories, nextCursor } = await getTrendingFeedPage(10);

    return (
        <ExploreClient initialStories={stories} initialCursor={nextCursor} />
    );
}
