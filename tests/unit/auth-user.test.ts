import { describe, expect, it } from 'vitest';
import { needsProfileCompletion, serializeAuthUser } from '@/lib/auth/user';

describe('auth user serialization', () => {
    it('marks new Google accounts as needing onboarding', () => {
        expect(needsProfileCompletion({ onboardingCompletedAt: null })).toBe(true);
        // A record missing the field entirely must still be treated as needing
        // onboarding — otherwise the DOB/age gate collected during onboarding is bypassed.
        expect(needsProfileCompletion({ onboardingCompletedAt: undefined })).toBe(true);
        expect(needsProfileCompletion({ onboardingCompletedAt: new Date() })).toBe(false);
    });

    it('includes onboarding state in the serialized auth user', () => {
        const serialized = serializeAuthUser({
            _id: { toString: () => '507f1f77bcf86cd799439011' },
            username: 'new_writer',
            email: 'writer@example.com',
            displayName: 'Writer',
            role: 'writer',
            visibility: 'public',
            onboardingCompletedAt: null,
            achievements: [],
        });

        expect(serialized.needsOnboarding).toBe(true);
        expect(serialized.username).toBe('new_writer');
    });
});
