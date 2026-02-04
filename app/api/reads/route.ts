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

const READ_DEDUPE_TTL_MS = 60_000;
const READ_DEDUPE_MAX_ENTRIES = 5_000;

type ReadDedupeCache = Map<string, number>;

function getReadDedupeCache(): ReadDedupeCache {
    const globalAny = globalThis as typeof globalThis & { __readDedupeCache?: ReadDedupeCache };
    if (!globalAny.__readDedupeCache) {
        globalAny.__readDedupeCache = new Map();
    }
    return globalAny.__readDedupeCache;
}

function shouldTrackRead(key: string): boolean {
    const cache = getReadDedupeCache();
    const now = Date.now();
    const last = cache.get(key);

    if (last && now - last < READ_DEDUPE_TTL_MS) {
        return false;
    }

    cache.set(key, now);

    if (cache.size > READ_DEDUPE_MAX_ENTRIES) {
        const overflow = cache.size - READ_DEDUPE_MAX_ENTRIES;
        let removed = 0;
        for (const cacheKey of cache.keys()) {
            cache.delete(cacheKey);
            removed += 1;
            if (removed >= overflow) {
                break;
            }
        }
    }

    return true;
}

export async function POST(request: NextRequest) {
    try {
        const rate = checkRateLimit(request, {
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

        if (!shouldTrackRead(dedupeKey)) {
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
            if (shouldTrackRead(storyDedupeKey)) {
                await EngagementService.incrementStoryReads(chapter.story.toString(), 1);
            }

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
