import type { Types } from 'mongoose';

// Kept as two shapes deliberately: the tuple preserves the literal types the
// Mongoose enum filter needs, while the Set stays `Set<string>` so `.has()` can
// still take an untyped status read off a lean document.
const HIDDEN_STATUSES = ['disabled', 'banned'] as const;
export const USER_STATUSES_HIDDEN_FROM_DISCOVERY = new Set<string>(HIDDEN_STATUSES);

type AuthorId = Types.ObjectId | string;

/** The user fields the visibility checks read. Loose on purpose: populated refs and lean docs both fit. */
export type ModeratedUser = {
    _id?: AuthorId;
    username?: unknown;
    displayName?: unknown;
    avatar?: unknown;
    role?: unknown;
    visibility?: unknown;
    moderation?: { status?: unknown; loginBlocked?: unknown } | null;
};

/** Set on a chapter by the admin tool when its author asked to be anonymized. */
export type ChapterAnonymization = { isAnonymized?: boolean; label?: string } | null | undefined;

/** What the public ever sees of an author. */
export type PublicAuthor = {
    _id?: AuthorId;
    username: string | null;
    displayName: string;
    avatar: string | null;
    isAnonymous?: true;
};

function isUserLike(value: unknown): value is ModeratedUser {
    return !!value && typeof value === 'object';
}

function toAnonymousAuthor(author: unknown, label?: string): PublicAuthor {
    return {
        _id: isUserLike(author) ? author._id : undefined,
        displayName: label || 'Anonymous',
        username: null,
        avatar: null,
        isAnonymous: true,
    };
}

export function shouldHideUserFromPublic(user: unknown): boolean {
    if (!isUserLike(user)) return true;
    if (isInternalOnlyUser(user)) return true;
    return isUserAccessBlocked(user);
}

export function isInternalOnlyUser(user: unknown): boolean {
    if (!isUserLike(user)) return true;
    if (user.visibility === 'staff-private' || user.visibility === 'system') return true;
    return user.role === 'admin';
}

/**
 * Blocked means `disabled` / `banned`, or `loginBlocked`. The `suspended` and
 * `muted` statuses are stored but not enforced anywhere yet.
 */
export function isUserAccessBlocked(user: unknown): boolean {
    if (!isUserLike(user)) return true;
    const status = user.moderation?.status;
    if (typeof status === 'string' && USER_STATUSES_HIDDEN_FROM_DISCOVERY.has(status)) {
        return true;
    }
    return user.moderation?.loginBlocked === true;
}

/**
 * `as const` on the enum values is load-bearing, not cosmetic. Mongoose types
 * the `role`/`visibility` filters against the schema's enum union, so a widened
 * `string` fails to typecheck at every call site (surfaced by mongoose 9.8).
 */
export function getPublicUserVisibilityFilter() {
    return {
        role: { $ne: 'admin' as const },
        visibility: { $nin: ['staff-private', 'system'] as const },
        'moderation.status': { $nin: HIDDEN_STATUSES },
        'moderation.loginBlocked': { $ne: true },
    };
}

/** Author fields to populate before `sanitizePublicAuthor`, which needs the moderation/role/visibility ones to decide what to hide. */
export const PUBLIC_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';

const nonBlank = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

export function sanitizePublicAuthor(author: unknown, anonymization?: ChapterAnonymization): PublicAuthor {
    const anonymizedLabel = nonBlank(anonymization?.label)?.trim() || undefined;

    if (anonymization?.isAnonymized || !isUserLike(author) || shouldHideUserFromPublic(author)) {
        return toAnonymousAuthor(author, anonymizedLabel);
    }

    const username = nonBlank(author.username);
    return {
        _id: author._id,
        username,
        displayName: nonBlank(author.displayName) || username || anonymizedLabel || 'Anonymous',
        avatar: nonBlank(author.avatar),
    };
}
