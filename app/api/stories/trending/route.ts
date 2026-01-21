// File: app/api/stories/trending/route.ts
// Purpose: Returns the top trending stories based on likes, chapters, and recency.
// Working: Queries published stories, sorts by totalLikes, totalChapters, and creation date, limits to 4.
// Used by: Frontend trending section on the homepage.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import { trendingCache, CacheKeys } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        // PERFORMANCE: Check cache first (60 second TTL)
        const cacheKey = CacheKeys.trending();
        const cached = trendingCache.get(cacheKey);

        if (cached) {
            return NextResponse.json(cached, {
                headers: {
                    'X-Cache': 'HIT',
                    'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                },
            });
        }

        await connectDB();

        // PERFORMANCE: Use lean() and only select needed fields to reduce data transfer
        const trendingStories = await Story.find({ status: 'published' })
            .select('title stats slug genre author')
            .populate('author', 'username displayName avatar')
            .sort({
                'stats.totalLikes': -1,
                'stats.totalChapters': -1,
                'createdAt': -1
            })
            .limit(4)
            .lean();

        const response = {
            stories: trendingStories
        };

        // Cache the response for 60 seconds
        trendingCache.set(cacheKey, response, 60000);

        return NextResponse.json(response, {
            headers: {
                'X-Cache': 'MISS',
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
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
