// File: app/api/reads/route.ts
// Purpose: Tracks reads for stories or chapters, incrementing read counters.
// Working: Validates input, updates read count on the target (story or chapter) and returns the new count.
// Used by: Frontend read tracking to record when a user reads a story or chapter.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';

export async function POST(request: NextRequest) {
    try {
        await connectDB();

        const body = await request.json();
        const { targetType, targetId } = body;

        // Validate input
        if (!targetType || !targetId) {
            return NextResponse.json(
                { error: 'targetType and targetId are required' },
                { status: 400 }
            );
        }

        if (targetType !== 'story' && targetType !== 'chapter') {
            return NextResponse.json(
                { error: 'targetType must be either "story" or "chapter"' },
                { status: 400 }
            );
        }

        // Validate ObjectId format
        const { isValidObjectId } = await import('mongoose');
        if (!isValidObjectId(targetId)) {
            return NextResponse.json(
                { error: 'Invalid targetId format' },
                { status: 400 }
            );
        }

        // Atomically increment the appropriate counter
        if (targetType === 'story') {
            const story = await Story.findByIdAndUpdate(
                targetId,
                { $inc: { 'stats.totalReads': 1 } },
                { new: true }
            );

            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }

            return NextResponse.json({
                success: true,
                reads: story.stats.totalReads,
            });
        } else {
            // targetType === 'chapter'
            const chapter = await Chapter.findByIdAndUpdate(
                targetId,
                { $inc: { 'stats.reads': 1 } },
                { new: true }
            );

            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }

            // Also increment the parent story's read count
            await Story.findByIdAndUpdate(
                chapter.story,
                { $inc: { 'stats.totalReads': 1 } }
            );

            return NextResponse.json({
                success: true,
                reads: chapter.stats.reads,
            });
        }
    } catch (error: any) {
        console.error('Track read error:', error);
        return NextResponse.json(
            { error: 'Failed to track read' },
            { status: 500 }
        );
    }
}
