import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';
import { getTrendingFeedPage } from '@/lib/services/StoryQueryService';

// Cached for everyone and refreshed every minute, so the home feed is served
// instantly and can be prefetched. It used to be rendered per request only to
// mark the viewer's likes, which StoryList now fetches after the page shows.
export const revalidate = 60;

export default async function HomePage() {
    const { stories, nextCursor } = await getTrendingFeedPage(6);
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <HomeContent initialStories={stories} initialCursor={nextCursor} />
            </div>
        </MainLayout>
    );
}
