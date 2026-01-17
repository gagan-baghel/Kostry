import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Like from '@/lib/models/Like';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ liked: false, likeCount: 0 });
        }

        const { searchParams } = new URL(request.url);
        const chapterId = searchParams.get('chapterId');
        const storyId = searchParams.get('storyId');

        if (!chapterId && !storyId) {
            return NextResponse.json(
                { error: 'Chapter ID or Story ID is required' },
                { status: 400 }
            );
        }

        const targetType = chapterId ? 'chapter' : 'story';
        const targetId = chapterId || storyId;

        const query = {
            user: user._id,
            $or: [
                { targetType, target: targetId },
                ...(chapterId ? [{ chapter: chapterId }] : [])
            ]
        };

        const like = await Like.findOne(query);

        // Fetch like count from the target
        let likeCount = 0;
        if (targetType === 'chapter') {
            const chapter = await Chapter.findById(targetId);
            likeCount = chapter?.stats?.likes ?? 0;
        } else {
            const story = await Story.findById(targetId);
            likeCount = story?.stats?.totalLikes ?? 0;
        }

        return NextResponse.json({ liked: !!like, likeCount });
    } catch (error: any) {
        console.error('Check like error:', error);
        return NextResponse.json(
            { error: 'Failed to check like status' },
            { status: 500 }
        );
    }
}
