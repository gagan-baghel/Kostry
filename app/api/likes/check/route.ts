// File: app/api/likes/check/route.ts
// Purpose: Checks if a user has liked a specific chapter or story.
// Working: Retrieves the authenticated user, validates query params, and queries the Like model.
// Used by: Frontend components that need like status (e.g., Like button).

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Like from '@/lib/models/Like';
import { getAuthUser } from '@/lib/middleware/auth';
import mongoose from 'mongoose';

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ liked: false });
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

        return NextResponse.json({ liked: !!like });

        return NextResponse.json({ liked: !!like });
    } catch (error: any) {
        console.error('Check like error:', error);
        return NextResponse.json(
            { error: 'Failed to check like status' },
            { status: 500 }
        );
    }
}
