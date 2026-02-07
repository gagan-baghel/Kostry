import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';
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

export default async function HomePage() {
    const initial = await getInitialStories();
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <HomeContent initialStories={initial.stories} initialCursor={initial.nextCursor} />
            </div>
        </MainLayout>
    );
}
