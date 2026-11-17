import type mongoose from 'mongoose';
import Chapter from '@/lib/models/Chapter';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId } from '@/lib/api/validation';

/**
 * Resolve a `[id]` route param that may be a chapter id or a chapter slug.
 *
 * Chapter slugs are unique **per story**, not globally — the unique index is
 * `{ story, slug }`, and pending submissions are slugged `<title>-pending` with
 * no story prefix at all, so two stories can genuinely hold the same slug.
 * `Chapter.findOne({ slug })` therefore picks an arbitrary one of them.
 *
 * The read route had a careful three-way resolution for this; the archive,
 * unarchive and delete routes each had `isValidObjectId(id) ? { _id: id } :
 * { slug: id }` and silently acted on whichever document came back first. One
 * resolver, used by all of them, is the only way that stays fixed.
 *
 * `storyId` scopes the lookup when the caller already knows the story, which
 * makes a slug unambiguous by definition. Without it, an ambiguous slug is a
 * 400 rather than a guess.
 */
export async function resolveChapterFilter(
    idOrSlug: string,
    options: { storyId?: string | null; session?: mongoose.ClientSession } = {},
): Promise<Record<string, unknown>> {
    const { storyId = null, session } = options;

    if (isValidObjectId(idOrSlug)) {
        return storyId ? { _id: idOrSlug, story: storyId } : { _id: idOrSlug };
    }

    if (storyId) {
        return { slug: idOrSlug, story: storyId };
    }

    // Two is all we need to know it is ambiguous; there is no reason to read more.
    const candidates = await Chapter.find({ slug: idOrSlug })
        .select('_id')
        .limit(2)
        .session(session ?? null)
        .lean();

    if (candidates.length === 0) {
        throw new HttpError(404, 'Chapter not found');
    }
    if (candidates.length > 1) {
        throw new HttpError(400, 'Chapter slug is ambiguous. Provide story in query.');
    }

    return { _id: candidates[0]._id };
}
