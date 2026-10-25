// Kept as two shapes deliberately: the tuple preserves the literal types the
// Mongoose enum filter needs, while the Set stays `Set<string>` so `.has()` can
// still take an untyped status read off a lean document.
const HIDDEN_STATUSES = ['disabled', 'banned'] as const;
export const USER_STATUSES_HIDDEN_FROM_DISCOVERY = new Set<string>(HIDDEN_STATUSES);

function toAnonymousAuthor(author: any, label?: string) {
  return {
    _id: author?._id,
    displayName: label || 'Anonymous',
    username: null,
    avatar: null,
    isAnonymous: true,
  };
}

export function shouldHideUserFromPublic(user: any): boolean {
  if (!user || typeof user !== 'object') return true;
  if (isInternalOnlyUser(user)) return true;
  return isUserAccessBlocked(user);
}

export function isInternalOnlyUser(user: any): boolean {
  if (!user || typeof user !== 'object') return true;
  if (user.visibility === 'staff-private' || user.visibility === 'system') return true;
  return user.role === 'admin';
}

/**
 * Blocked means `disabled` / `banned`, or `loginBlocked`. The `suspended` and
 * `muted` statuses are stored but not enforced anywhere yet.
 */
export function isUserAccessBlocked(user: any): boolean {
  if (!user || typeof user !== 'object') return true;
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

export function sanitizePublicAuthor(author: any, anonymization?: any) {
  const anonymizedLabel = typeof anonymization?.label === 'string' && anonymization.label.trim()
    ? anonymization.label.trim()
    : undefined;

  if (anonymization?.isAnonymized) {
    return toAnonymousAuthor(author, anonymizedLabel);
  }

  if (!author || typeof author !== 'object') {
    return toAnonymousAuthor(author, anonymizedLabel);
  }

  if (shouldHideUserFromPublic(author)) {
    return toAnonymousAuthor(author, anonymizedLabel);
  }

  const username = typeof author.username === 'string' && author.username.trim()
    ? author.username
    : null;
  const displayName = typeof author.displayName === 'string' && author.displayName.trim()
    ? author.displayName
    : username || anonymizedLabel || 'Anonymous';
  const avatar = typeof author.avatar === 'string' && author.avatar.trim()
    ? author.avatar
    : null;

  return {
    _id: author._id,
    username,
    displayName,
    avatar,
  };
}

export function sanitizeAnonymizedAuthor(author: any, anonymization: any) {
  return sanitizePublicAuthor(author, anonymization);
}
