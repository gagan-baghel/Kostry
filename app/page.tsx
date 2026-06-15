import { cookies } from 'next/headers';
import { MainLayout } from '@/components/layout/MainLayout';
import { HomeContent } from '@/components/home/HomeContent';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
// Registers the User schema so Story.populate('author') works. Without this,
// Mongoose throws MissingSchemaError("User") and the home feed silently renders
// empty (the populate fails before any story is returned).
import '@/lib/models/User';
import { readSessionToken } from '@/lib/auth/session';
import { EngagementService } from '@/lib/services/EngagementService';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';

export const dynamic = 'force-dynamic';

async function fetchInitialHomeStories() {
    try {
        await connectDB();

        const cookieStore = await cookies();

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
            .select('title slug description genre tags stats createdAt updatedAt author')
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

        // Serialize before handing off to the Client Component: `.lean()` still
        // returns ObjectId `_id`s and `Date` fields (createdAt, author ids), all
        // of which carry `toJSON` methods that React refuses to pass across the
        // Server→Client boundary. Convert them to plain strings/numbers here.
        const serializedStories = JSON.parse(JSON.stringify(normalized));

        return { stories: serializedStories, nextCursor };
    } catch (error) {
        // Keep the empty-state fallback (the home page should still render), but
        // surface the failure instead of masking a broken DB/query as an empty
        // feed — otherwise regressions here are invisible.
        console.error('fetchInitialHomeStories failed:', error);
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
