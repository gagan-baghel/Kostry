export const SYSTEM_ANONYMOUS_CLERK_ID = 'system-anonymous';
export const USER_STATUSES_HIDDEN_FROM_DISCOVERY = new Set(['disabled', 'banned']);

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
  if (user.clerkUserId === SYSTEM_ANONYMOUS_CLERK_ID) return true;
  if (user.visibility === 'staff-private' || user.visibility === 'system') return true;
  return user.role === 'admin';
}

export function isUserAccessBlocked(user: any): boolean {
  if (!user || typeof user !== 'object') return true;
  const status = user.moderation?.status;
  if (typeof status === 'string' && USER_STATUSES_HIDDEN_FROM_DISCOVERY.has(status)) {
    return true;
  }
  return user.moderation?.loginBlocked === true;
}

export function getPublicUserVisibilityFilter() {
  return {
    role: { $ne: 'admin' },
    visibility: { $nin: ['staff-private', 'system'] },
    clerkUserId: { $ne: SYSTEM_ANONYMOUS_CLERK_ID },
    'moderation.status': { $nin: Array.from(USER_STATUSES_HIDDEN_FROM_DISCOVERY) },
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
