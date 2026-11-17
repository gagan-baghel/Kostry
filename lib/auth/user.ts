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

/** Where a just-signed-in user who has not finished their profile goes, keeping where they were headed. */
export function onboardingHref(nextUrl: string) {
    const params = new URLSearchParams({ onboarding: '1' });
    if (nextUrl && nextUrl !== '/') params.set('next', nextUrl);
    return `/settings/profile?${params.toString()}`;
}
