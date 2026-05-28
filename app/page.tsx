import { cookies } from 'next/headers';
import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { getSessionCookie, readSessionToken } from '@/lib/auth/session';
import { EngagementService } from '@/lib/services/EngagementService';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

async function fetchInitialHomeStories() {
    try {
        await connectDB();

        const cookieStore = await cookies();
        const cookieHeader = cookieStore.toString();

        // Resolve the authenticated user from the cookie (best-effort — no DB hit needed here).
        let userId: string | null = null;
        const sessionToken = cookieStore.get('kostry_session')?.value || null;
        const session = await readSessionToken(sessionToken);
        if (session?.sub) {
            userId = session.sub;
        }

        const sortOrder: Record<string, 1 | -1> = {
            'stats.totalLikes': -1,
            'stats.totalReads': -1,
            createdAt: -1,
            _id: -1,
        };

        const stories = await Story.find({ status: 'published' })
            .select('title slug description genre tags stats createdAt author')
            .populate('author', 'username displayName avatar moderation role visibility')
            .sort(sortOrder)
            .limit(6)
            .lean();

        let normalized = stories.map((story: any) => ({
            ...story,
            author: sanitizePublicAuthor(story.author),
            isLiked: false,
            isBookmarked: false,
        }));

        if (userId && normalized.length > 0) {
            const storyIds = normalized.map((s: any) => s._id.toString());
            const flags = await EngagementService.getEngagementFlags(userId, 'story', storyIds);
            normalized = normalized.map((story: any) => ({
                ...story,
                isLiked: flags.liked.has(story._id.toString()),
                isBookmarked: flags.bookmarked.has(story._id.toString()),
            }));
        }

        // Build a next cursor in the same format the API uses so infinite-scroll works.
        const lastStory = normalized[normalized.length - 1] as any;
        const nextCursor = normalized.length === 6 && lastStory
            ? Buffer.from(JSON.stringify({
                values: {
                    'stats.totalLikes': lastStory.stats?.totalLikes ?? 0,
                    'stats.totalReads': lastStory.stats?.totalReads ?? 0,
                    createdAt: lastStory.createdAt instanceof Date
                        ? lastStory.createdAt.toISOString()
                        : lastStory.createdAt,
                    _id: lastStory._id.toString(),
                },
                _id: lastStory._id.toString(),
            })).toString('base64url')
            : null;

        return { stories: normalized, nextCursor };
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
