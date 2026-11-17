// Read tracking: story views, chapter reads and 30-second chapter "dwells".
// Views and reads bump public counters; signed-in readers also get the event in
// their reading history (for recommendations). Dwells only touch the history.

import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import { EngagementService } from '@/lib/services/EngagementService';
import { recordReadSignal, type ReadSignal } from '@/lib/services/RecommendationService';
import { HttpError } from '@/lib/api/transaction';
import { log } from '@/lib/log';

export type ReadEvent = { targetType: 'story' | 'chapter'; targetId: string; event?: 'dwell' };

const READ_DEDUPE_WINDOW_MS = 10_000;
const MAX_DEDUPE_ENTRIES = 10_000;

// ponytail: per-instance memory, so the same IP can count once per warm
// instance inside the window. Move to the RateLimit collection if counts drift.
const globalStore = globalThis as typeof globalThis & { __readDedupeStore?: Map<string, number> };
const dedupeStore = (globalStore.__readDedupeStore ??= new Map());

/** True when this client already counted this target inside the window; records the hit otherwise. */
function isDuplicate(key: string, now = Date.now()): boolean {
    if (dedupeStore.size > MAX_DEDUPE_ENTRIES) {
        for (const [entry, ts] of dedupeStore) {
            if (now - ts > READ_DEDUPE_WINDOW_MS) dedupeStore.delete(entry);
        }
    }
    const lastSeen = dedupeStore.get(key);
    if (lastSeen && now - lastSeen < READ_DEDUPE_WINDOW_MS) return true;
    dedupeStore.set(key, now);
    return false;
}

/** The signed-in reader's own history. Never fails the read. */
async function recordForViewer(viewerId: string | undefined, storyId: unknown, kind: ReadSignal) {
    if (!viewerId) return;
    try {
        await recordReadSignal(viewerId, storyId, kind);
    } catch (error) {
        log.warn('reads.record_signal_failed', { error });
    }
}

async function requireStory(id: string, viewerId?: string) {
    const story = await EngagementService.ensureStoryExists(id, viewerId);
    if (!story) throw new HttpError(404, 'Story not found');
    return story;
}

async function requireChapter(id: string, viewerId?: string) {
    const chapter = await EngagementService.ensureChapterExists(id, viewerId);
    if (!chapter) throw new HttpError(404, 'Chapter not found');
    return chapter;
}

/**
 * Records one read event and returns the target's public read count (absent
 * for dwells). Repeat views from the same client within 10s are not counted.
 */
export async function trackRead(input: ReadEvent, clientKey: string, viewerId?: string): Promise<number | undefined> {
    const { targetType, targetId } = input;

    if (input.event === 'dwell') {
        if (targetType !== 'chapter') throw new HttpError(400, 'Dwell events are for chapters');
        const chapter = await requireChapter(targetId, viewerId);
        await recordForViewer(viewerId, chapter.story, 'dwell');
        return undefined;
    }

    if (isDuplicate(`${clientKey}:${targetType}:${targetId}`)) {
        return targetType === 'story'
            ? (await requireStory(targetId, viewerId)).stats.totalReads
            : (await requireChapter(targetId, viewerId)).stats.reads;
    }

    if (targetType === 'story') {
        await requireStory(targetId, viewerId);
        await EngagementService.incrementStoryReads(targetId, 1);
        await recordForViewer(viewerId, targetId, 'view');
        const updated = await Story.findById(targetId).select('stats.totalReads').lean();
        if (!updated) throw new HttpError(404, 'Story not found');
        return updated.stats.totalReads;
    }

    const chapter = await requireChapter(targetId, viewerId);
    await EngagementService.incrementChapterReads(targetId, 1);
    // A chapter read is also a read of its story.
    await EngagementService.incrementStoryReads(chapter.story.toString(), 1);
    await recordForViewer(viewerId, chapter.story, 'chapter');
    const updated = await Chapter.findById(targetId).select('stats.reads').lean();
    if (!updated) throw new HttpError(404, 'Chapter not found');
    return updated.stats.reads;
}
