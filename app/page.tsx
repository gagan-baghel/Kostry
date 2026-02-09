import { headers } from 'next/headers';
import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function fetchInitialHomeStories() {
    try {
        const headerList = await headers();
        const host = headerList.get('host');
        const proto = headerList.get('x-forwarded-proto') || 'http';
        const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
        const cookie = headerList.get('cookie') || '';

        const params = new URLSearchParams({
            sort: 'trending',
            limit: '6',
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

export default async function HomePage() {
    const { stories, nextCursor } = await fetchInitialHomeStories();
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <HomeContent initialStories={stories} initialCursor={nextCursor} />
            </div>
        </MainLayout>
    );
}
