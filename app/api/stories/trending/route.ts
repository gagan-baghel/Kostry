// File: app/api/stories/trending/route.ts
// Purpose: The four top trending stories, with the viewer's like/bookmark flags.
// Working: Sorts published stories by likes, reads, chapters and recency, drops hidden authors and keeps 4. The list is cached for 60s and purged on catalogue writes.
// Used by: The trending card in the right sidebar (SidebarRight).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { unstable_cache } from 'next/cache';
import { CATALOG_TAG, PUBLIC_IDENTITY_TAG } from '@/lib/cache-tags';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { shouldHideUserFromPublic, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

const PUBLIC_STORY_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';

export const dynamic = 'force-dynamic';

const loadTrending = unstable_cache(async () => {
    await connectDB();
        // PERFORMANCE: Use lean() and only select needed fields to reduce data transfer
        // Over-fetch, then drop stories by banned or disabled authors: a
        // recommendation surface shouldn't amplify them (the same visibility
        // rule the For You engine applies). Direct links still work.
        const TRENDING_COUNT = 4;
        const fetched = await Story.find({ status: 'published' })
            .select('title stats slug genre author')
            .populate('author', PUBLIC_STORY_AUTHOR_SELECT)
            .sort({
                'stats.totalLikes': -1,
                'stats.totalReads': -1,
                'stats.totalChapters': -1,
                'createdAt': -1
            })
            .limit(TRENDING_COUNT * 3)
            .lean();
        const trendingStories = fetched
            .filter((story: any) => story.author && !shouldHideUserFromPublic(story.author))
            .slice(0, TRENDING_COUNT);

        trendingStories.forEach((story: any) => {
            story.author = sanitizePublicAuthor(story.author);
        });

    return JSON.parse(JSON.stringify(trendingStories));
}, ['trending-stories-v2'], { revalidate: 60, tags: [CATALOG_TAG, PUBLIC_IDENTITY_TAG] });

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:trending', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        const user = await getAuthUser(request);
        const trendingStories: any[] = await loadTrending();

        if (user && trendingStories.length > 0) {
            const storyIds = trendingStories.map(s => s._id.toString());
            const flags = await EngagementService.getEngagementFlags(
                user._id.toString(),
                'story',
                storyIds
            );

            trendingStories.forEach((story: any) => {
                story.isLiked = flags.liked.has(story._id.toString());
                story.isBookmarked = flags.bookmarked.has(story._id.toString());
            });
        } else {
            trendingStories.forEach((story: any) => {
                story.isLiked = false;
                story.isBookmarked = false;
            });
        }

        const response = {
            stories: trendingStories
        };

        return NextResponse.json(response, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            },
        });

    } catch (error: any) {
        console.error('Get trending stories error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch trending stories' },
            { status: 500 }
        );
    }
}
