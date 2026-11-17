import { apiFetch } from '@/lib/client/api';
type CommentPage<T> = { comments?: T[]; pagination?: { nextCursor?: string | null } };

export async function loadComments<T extends { _id: string }>(url: string, signal: AbortSignal): Promise<T[]> {
    const comments = new Map<string, T>();
    const cursors = new Set<string>();
    let cursor: string | null = null;
    do {
        const data: CommentPage<T> | null = await apiFetch<CommentPage<T> | null>(
            `${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
            { signal },
        );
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
