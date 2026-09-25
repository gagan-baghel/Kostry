// File: app/api/reads/route.ts
// Purpose: Tracks reads for stories or chapters, incrementing read counters.
// Working: Validates input, updates read count on the target (story or chapter) and returns the new count.
// Used by: Frontend read tracking to record when a user reads a story or chapter.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import { EngagementService } from '@/lib/services/EngagementService';
import { rateLimitGuard, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { getAuthUser } from '@/lib/middleware/auth';
import { recordReadSignal, type ReadSignal } from '@/lib/services/RecommendationService';

const READ_DEDUPE_WINDOW_MS = 10_000;
const MAX_DEDUPE_ENTRIES = 10_000;

type ReadDedupeStore = Map<string, number>;

function getReadDedupeStore(): ReadDedupeStore {
    const globalAny = globalThis as typeof globalThis & { __readDedupeStore?: ReadDedupeStore };
    if (!globalAny.__readDedupeStore) {
        globalAny.__readDedupeStore = new Map();
    }
    return globalAny.__readDedupeStore;
}

function pruneReadDedupeStore(store: ReadDedupeStore, now: number) {
    if (store.size <= MAX_DEDUPE_ENTRIES) return;
    for (const [key, ts] of store.entries()) {
        if (now - ts > READ_DEDUPE_WINDOW_MS) {
            store.delete(key);
        }
    }
}

/**
 * Who read what, for recommendations. The counters above are anonymous
 * totals; this is the signed-in reader's own history. Never fails the read.
 */
async function recordForViewer(viewerId: string | undefined, storyId: unknown, kind: ReadSignal) {
    if (!viewerId) return;
    try {
        await recordReadSignal(viewerId, storyId, kind);
    } catch (error) {
        console.error('recordReadSignal failed:', error);
    }
}

async function getReadableStory(storyId: string, viewerId?: string | null) {
    const story = await Story.findById(storyId).select('stats.totalReads author status');
    if (!story) return null;
    if (story.status !== 'published') {
        if (!viewerId || story.author.toString() !== viewerId) {
            return null;
        }
    }
    return story;
}

async function getReadableChapter(chapterId: string, viewerId?: string | null) {
    const chapter = await Chapter.findById(chapterId).select('stats.reads story author isArchived');
    if (!chapter || chapter.isArchived) return null;
    const story = await Story.findById(chapter.story).select('author status');
    if (!story) return null;
    if (story.status !== 'published') {
        const canView = !!viewerId && (
            story.author.toString() === viewerId ||
            chapter.author.toString() === viewerId
        );
        if (!canView) {
            return null;
        }
    }
    return chapter;
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'reads:track', limit: 120, windowMs: 60_000 },
            'Too many read events. Please try again later.'
        );
        if (limited) return limited;

        await connectDB();
        const viewer = await getAuthUser(request);
        const viewerId = viewer?._id?.toString();

        const body = await request.json();
        const { targetType, targetId, event } = body;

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

        // A dwell is sent once a reader has actually spent time in a chapter.
        // It feeds read-through (readers who kept reading) and touches no
        // public counter, so it needs a reader to attribute it to.
        if (event === 'dwell') {
            if (targetType !== 'chapter') {
                return NextResponse.json({ error: 'Dwell events are for chapters' }, { status: 400 });
            }
            const chapter = await getReadableChapter(targetId, viewerId);
            if (!chapter) {
                return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
            }
            await recordForViewer(viewerId, chapter.story, 'dwell');
            return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
        }

        const dedupeKey = `${getClientIp(request)}:${targetType}:${targetId}`;
        const store = getReadDedupeStore();
        const now = Date.now();
        pruneReadDedupeStore(store, now);
        const lastSeen = store.get(dedupeKey);
        if (lastSeen && now - lastSeen < READ_DEDUPE_WINDOW_MS) {
            if (targetType === 'story') {
                const story = await getReadableStory(targetId, viewerId);
                if (!story) {
                    return NextResponse.json(
                        { error: 'Story not found' },
                        { status: 404 }
                    );
                }

                return NextResponse.json({
                    success: true,
                    reads: story.stats.totalReads,
                }, {
                    headers: { 'Cache-Control': 'no-store' }
                });
            }

            const chapter = await getReadableChapter(targetId, viewerId);
            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }

            return NextResponse.json({
                success: true,
                reads: chapter.stats.reads,
            }, {
                headers: { 'Cache-Control': 'no-store' }
            });
        }

        store.set(dedupeKey, now);

        // Atomically increment the appropriate counter
        if (targetType === 'story') {
            const story = await getReadableStory(targetId, viewerId);
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
            await EngagementService.incrementStoryReads(targetId, 1);
            await recordForViewer(viewerId, targetId, 'view');
            const updatedStory = await Story.findById(targetId).select('stats.totalReads');

            if (!updatedStory) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }

            return NextResponse.json({
                success: true,
                reads: updatedStory.stats.totalReads,
            }, {
                headers: { 'Cache-Control': 'no-store' }
            });
        } else {
            // targetType === 'chapter'
            const chapter = await getReadableChapter(targetId, viewerId);

            if (!chapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }

            await EngagementService.incrementChapterReads(targetId, 1);

            // Also increment the parent story's read count
            await EngagementService.incrementStoryReads(chapter.story.toString(), 1);
            await recordForViewer(viewerId, chapter.story, 'chapter');

            const updatedChapter = await Chapter.findById(targetId).select('stats.reads');
            if (!updatedChapter) {
                return NextResponse.json(
                    { error: 'Chapter not found' },
                    { status: 404 }
                );
            }

            return NextResponse.json({
                success: true,
                reads: updatedChapter.stats.reads,
            }, {
                headers: { 'Cache-Control': 'no-store' }
            });
        }
    } catch (error: any) {
        console.error('Track read error:', error);
        return handleApiError(error, 'Failed to track read');
    }
}
