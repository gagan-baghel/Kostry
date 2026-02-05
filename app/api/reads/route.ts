// File: app/api/reads/route.ts
// Purpose: Tracks reads for stories or chapters, incrementing read counters.
// Working: Validates input, updates read count on the target (story or chapter) and returns the new count.
// Used by: Frontend read tracking to record when a user reads a story or chapter.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import { EngagementService } from '@/lib/services/EngagementService';
import { checkRateLimit } from '@/lib/rate-limit';
import { csrfGuard } from '@/lib/csrf';
import { shouldTrackRead } from '@/lib/read-dedupe';
import { handleApiError } from '@/lib/api/handle-api-error';

const READ_DEDUPE_TTL_MS = 60_000;

export async function POST(request: NextRequest) {
    try {
        const csrfError = csrfGuard(request);
        if (csrfError) return csrfError;

        const rate = await checkRateLimit(request, {
            key: 'reads:track',
            limit: 120,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many read events. Please try again later.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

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

        const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
        const ip = forwardedFor || request.headers.get('x-real-ip') || request.ip || 'unknown';
        const dedupeKey = `${ip}:${targetType}:${targetId}`;

        if (!await shouldTrackRead(dedupeKey, READ_DEDUPE_TTL_MS)) {
            return NextResponse.json({
                success: true,
                deduped: true,
            });
        }

        // Atomically increment the appropriate counter
        if (targetType === 'story') {
            await EngagementService.incrementStoryReads(targetId, 1);
            const story = await Story.findById(targetId).select('stats.totalReads');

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
            await EngagementService.incrementChapterReads(targetId, 1);
            const chapter = await Chapter.findById(targetId).select('stats.reads story');

            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }

            // Also increment the parent story's read count (deduped per story)
            const storyDedupeKey = `${ip}:story:${chapter.story.toString()}`;
            if (await shouldTrackRead(storyDedupeKey, READ_DEDUPE_TTL_MS)) {
                await EngagementService.incrementStoryReads(chapter.story.toString(), 1);
            }

            return NextResponse.json({
                success: true,
                reads: chapter.stats.reads,
            });
        }
    } catch (error: any) {
        console.error('Track read error:', error);
        return handleApiError(error, 'Failed to track read');
    }
}
