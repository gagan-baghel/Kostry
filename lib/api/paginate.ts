/**
 * Keyset pagination helper for rows fetched with `.limit(pageSize + 1)`.
 *
 * The extra row is a probe: its only job is to answer "is there another page"
 * without a second count query. It must never be rendered, and it must never
 * become the cursor — the next page starts *after* the last row the caller
 * actually received, so handing back the probe's id would skip it.
 *
 * The cursor is taken from the raw page rather than from whatever the caller
 * filters afterwards. A page whose rows are all hidden or filtered out still
 * has to yield a cursor, or the list terminates early and everything behind it
 * becomes unreachable.
 */
export type Page<T> = {
    pageDocs: T[];
    hasMore: boolean;
    nextCursor: string | null;
};

export function takePage<T extends { _id: unknown }>(docs: T[], pageSize: number): Page<T> {
    const hasMore = docs.length > pageSize;
    const pageDocs = hasMore ? docs.slice(0, pageSize) : docs;
    const last = pageDocs[pageDocs.length - 1];

    return {
        pageDocs,
        hasMore,
        nextCursor: hasMore && last ? String(last._id) : null,
    };
}

/** Parses an integer query param and clamps it to [min, max]; missing or non-numeric values give `fallback`. */
export function clampInt(raw: string | null, min: number, max: number, fallback: number): number {
    const value = parseInt(raw ?? '', 10);
    return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
}
