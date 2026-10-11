export async function loadComments<T extends { _id: string }>(url: string, signal: AbortSignal): Promise<T[]> {
    const comments = new Map<string, T>();
    const cursors = new Set<string>();
    let cursor: string | null = null;
    do {
        const response: Response = await fetch(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal });
        const data: { comments?: T[]; error?: string; pagination?: { nextCursor?: string | null } } | null = await response.json();
        if (!response.ok) throw new Error(data?.error || 'Unable to load comments right now.');
        if (!data || !Array.isArray(data.comments)) throw new Error('Invalid comments response');
        for (const comment of data.comments as T[]) comments.set(comment._id, comment);
        cursor = data.pagination?.nextCursor ?? null;
        if (cursor !== null) {
            if (typeof cursor !== 'string' || cursors.has(cursor)) throw new Error('Invalid comments pagination');
            cursors.add(cursor);
        }
    } while (cursor);
    return [...comments.values()];
}
