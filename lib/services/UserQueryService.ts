import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getPublicUserVisibilityFilter } from '@/lib/utils/anonymization';

export type PublicProfileMetadata = {
    username: string;
    displayName: string;
    bio?: string;
    avatar?: string;
};

/**
 * Minimal profile lookup for generateMetadata.
 *
 * Applies the same visibility filter the public API uses, so a banned,
 * disabled, admin or system account never gets a shareable social card — and
 * `null` is returned rather than a partial record, letting the caller emit
 * noindex instead of confirming the handle exists.
 */
export async function getPublicProfileForMetadata(
    username: string
): Promise<PublicProfileMetadata | null> {
    const normalized = username?.trim();
    if (!normalized) return null;

    try {
        await connectDB();
        const user = await User.findOne({
            ...getPublicUserVisibilityFilter(),
            username: normalized,
        })
            .select('username displayName bio avatar')
            .collation({ locale: 'en', strength: 2 }) // case-insensitive, index-friendly
            .lean();

        if (!user) return null;

        return {
            username: user.username,
            displayName: user.displayName,
            bio: user.bio,
            avatar: user.avatar,
        };
    } catch (error) {
        // Metadata must never take the page down; fall back to the generic card.
        console.error('getPublicProfileForMetadata failed:', error);
        return null;
    }
}
