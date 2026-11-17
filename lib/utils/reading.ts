/**
 * Length signals for content.
 *
 * These are cheap scalar features that retrieval systems (and Google's rich
 * results) use to rank and filter candidates before doing anything expensive.
 * "A completed 12,000-word branching horror story" is a retrievable
 * description; "a story" is not.
 */

const WORDS_PER_MINUTE = 220;

export function countWords(text?: string | null): number {
    if (!text) return 0;
    const plain = text
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return plain ? plain.split(' ').length : 0;
}

export function readingMinutes(wordCount: number): number {
    if (wordCount <= 0) return 0;
    return Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE));
}

/** ISO 8601 duration, which is what schema.org `timeRequired` expects. */
export function readingDuration(wordCount: number): string | undefined {
    const minutes = readingMinutes(wordCount);
    return minutes > 0 ? `PT${minutes}M` : undefined;
}
