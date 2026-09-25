// File: app/api/stories/trending/route.ts
// Purpose: Returns the top trending stories based on likes, chapters, and recency.
// Working: Queries published stories, sorts by totalLikes, totalChapters, and creation date, limits to 4.
// Used by: Frontend trending section on the homepage.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { trendingCache, CacheKeys } from '@/lib/cache';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { isUserAccessBlocked, sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

const PUBLIC_STORY_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'stories:trending', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

        const user = await getAuthUser(request);
        const cacheKey = CacheKeys.trending();
        const cached = !user ? await trendingCache.get(cacheKey) : null;

        if (cached) {
            return NextResponse.json(cached, {
                headers: {
                    'X-Cache': 'HIT',
                    'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                    'Vary': 'Cookie',
                },
            });
        }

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
            .filter((story: any) => story.author && !isUserAccessBlocked(story.author))
            .slice(0, TRENDING_COUNT);

        trendingStories.forEach((story: any) => {
            story.author = sanitizePublicAuthor(story.author);
        });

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

        if (!user) {
            // Cache the response for 60 seconds for anonymous users
            await trendingCache.set(cacheKey, response, 60000);
        }

        return NextResponse.json(response, {
            headers: {
                'X-Cache': 'MISS',
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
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
