import type { Metadata } from 'next';
import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';
import { getPublicForYouPage } from '@/lib/services/RecommendationService';
import { log } from '@/lib/log';

// Cached for everyone and refreshed every minute, so the home feed is served
// instantly and can be prefetched. This is the public For You ranking; a
// signed-in reader's StoryList swaps in their personal feed once it loads.
export const revalidate = 60;

// The link people share most. LinkedIn, Slack and X build the preview card
// from these tags; the image is app/opengraph-image.tsx.
export const metadata: Metadata = {
    alternates: { canonical: '/' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/',
        title: 'Kostry — where stories branch into infinite universes',
        description:
            'Every reader becomes a co-author. Read, branch and write collaborative stories together on Kostry.',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Kostry — where stories branch into infinite universes',
        description:
            'Every reader becomes a co-author. Read, branch and write collaborative stories together on Kostry.',
    },
};

async function loadFirstPage() {
    try {
        return await getPublicForYouPage(6);
    } catch (error) {
        // Render with an empty feed and let the client fetch it, rather than
        // failing the page; logged so a broken ranking isn't mistaken for "no stories".
        log.error('home.feed_failed', { error });
        return { stories: [], nextCursor: null };
    }
}

export default async function HomePage() {
    const { stories, nextCursor } = await loadFirstPage();
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <HomeContent initialStories={stories} initialCursor={nextCursor} />
            </div>
        </MainLayout>
    );
}
