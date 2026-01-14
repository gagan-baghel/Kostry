import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const trendingStories = await Story.find({ status: 'published' })
            .select('title stats slug genre')
            .sort({
                'stats.totalLikes': -1,
                'stats.totalChapters': -1,
                'createdAt': -1
            })
            .limit(4)
            .lean();

        return NextResponse.json({
            stories: trendingStories
        });

    } catch (error: any) {
        console.error('Get trending stories error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch trending stories' },
            { status: 500 }
        );
    }
}
