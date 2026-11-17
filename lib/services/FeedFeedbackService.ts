// Negative feedback on recommendations: "not interested" in a story, and muting authors.

import { Types } from 'mongoose';
import User from '@/lib/models/User';
import Story from '@/lib/models/Story';
import type { AuthUser } from '@/lib/middleware/auth';
import { setNotInterested } from '@/lib/services/RecommendationService';
import { HttpError } from '@/lib/api/transaction';
import { PUBLIC_AUTHOR_SELECT, sanitizePublicAuthor } from '@/lib/utils/anonymization';

/** Plenty for real use; stops the array on the user document growing without bound. */
export const MAX_MUTED_AUTHORS = 500;

export async function listMutedAuthors(user: AuthUser) {
    const muted = await User.find({ _id: { $in: user.mutedAuthors || [] } })
        .select(PUBLIC_AUTHOR_SELECT)
        .lean();
    return muted.map((author) => sanitizePublicAuthor(author));
}

export async function markNotInterested(user: AuthUser, storyId: string) {
    if (!(await Story.exists({ _id: storyId, status: 'published' }))) throw new HttpError(404, 'Story not found');
    await setNotInterested(user._id, storyId, true);
}

/** Mutes an author from the viewer's feeds. Already muted counts as success. */
export async function muteAuthor(user: AuthUser, authorId: string) {
    if (authorId === String(user._id)) throw new HttpError(400, 'You cannot mute yourself');
    if (!(await User.exists({ _id: authorId }))) throw new HttpError(404, 'Author not found');

    // The size guard lives in the filter so two racing mutes can't both squeeze past the cap.
    const result = await User.updateOne(
        { _id: user._id, [`mutedAuthors.${MAX_MUTED_AUTHORS - 1}`]: { $exists: false } },
        { $addToSet: { mutedAuthors: new Types.ObjectId(authorId) } },
    );
    if (result.matchedCount === 0) {
        throw new HttpError(400, `You can mute up to ${MAX_MUTED_AUTHORS} authors. Unmute someone first.`);
    }
}

export async function unmuteAuthor(user: AuthUser, authorId: string) {
    await User.updateOne({ _id: user._id }, { $pull: { mutedAuthors: new Types.ObjectId(authorId) } });
}
