import { calculateAgeFromDob, formatDobForInput, parseDobInput } from '@/lib/utils/age';

export type AuthUserResponse = {
    _id: string;
    id: string;
    username: string;
    email: string;
    displayName: string;
    role: string;
    visibility?: string;
    needsOnboarding: boolean;
    dob?: string;
    avatar?: string;
    bio?: string;
    location?: string;
    website?: string;
    achievements?: string[];
    /** Only on GET /api/auth/me; drives the nav badge. Capped at 99. */
    unreadNotifications?: number;
};

export function normalizeEmail(value: unknown): string | null {
    if (typeof value !== 'string') {
        return null;
    }

    const normalized = value.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        return null;
    }
    return normalized;
}

export function normalizeUsername(value: unknown): string | null {
    if (typeof value !== 'string') {
        return null;
    }

    const normalized = value.trim();
    if (normalized.length < 3 || normalized.length > 30) {
        return null;
    }
    return normalized;
}

export function normalizeDisplayName(value: unknown): string | null {
    if (typeof value !== 'string') {
        return null;
    }

    const normalized = value.trim();
    if (!normalized || normalized.length > 50) {
        return null;
    }
    return normalized;
}

export function normalizeDob(value: unknown) {
    if (value === undefined) {
        return { value: undefined as Date | undefined, error: null as string | null };
    }

    if (value === null || value === '') {
        return { value: null as Date | null, error: null as string | null };
    }

    const parsed = parseDobInput(value);
    if (!parsed) {
        return { value: undefined as Date | undefined, error: 'Date of birth must be a valid date' };
    }

    const age = calculateAgeFromDob(parsed);
    if (age === null || age < 13 || age > 120) {
        return { value: undefined as Date | undefined, error: 'You must be between 13 and 120 years old' };
    }

    return { value: parsed, error: null as string | null };
}

export function needsProfileCompletion(user: { onboardingCompletedAt?: Date | string | null }) {
    return user.onboardingCompletedAt == null;
}

type SerializableUser = {
    _id: { toString(): string };
    username: string;
    email: string;
    displayName: string;
    role: string;
    visibility?: string;
    onboardingCompletedAt?: Date | string | null;
    dob?: Date | null;
    avatar?: string;
    bio?: string;
    location?: string;
    website?: string;
    achievements?: string[];
};

export function serializeAuthUser(user: SerializableUser): AuthUserResponse {
    return {
        _id: user._id.toString(),
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        visibility: user.visibility,
        needsOnboarding: needsProfileCompletion(user),
        dob: user.dob ? formatDobForInput(user.dob) : undefined,
        avatar: user.avatar,
        bio: user.bio,
        location: user.location,
        website: user.website,
        achievements: user.achievements || [],
    };
}
