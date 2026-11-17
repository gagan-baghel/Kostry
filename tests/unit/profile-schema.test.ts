import { describe, expect, it } from 'vitest';
import { parseOrThrow, profileUpdateSchema } from '@/lib/api/schemas';
import { HttpError } from '@/lib/api/transaction';

const messageFor = (body: unknown) => {
    try {
        parseOrThrow(profileUpdateSchema, body);
        return null;
    } catch (error) {
        expect(error).toBeInstanceOf(HttpError);
        return (error as HttpError).message;
    }
};

describe('profileUpdateSchema', () => {
    it('accepts partial updates and nulls', () => {
        expect(messageFor({ displayName: 'Ana', bio: null, username: '' })).toBeNull();
    });
    it('keeps the settings form messages', () => {
        expect(messageFor({ displayName: 5 })).toBe('Display name must be a string');
        expect(messageFor({ bio: 3 })).toBe('Bio must be a string');
        expect(messageFor({ displayName: 'x'.repeat(51) })).toBe('Display name must be less than 50 characters');
        expect(messageFor({ username: 'ab' })).toBe('Username must be between 3 and 30 characters');
        expect(messageFor({ location: ` ${'x'.repeat(101)} ` })).toBe('Location must be 100 characters or fewer');
        expect(messageFor({ website: 'x'.repeat(201) })).toBe('Website must be 200 characters or fewer');
        expect(messageFor({ bio: 'x'.repeat(501) })).toBe('Bio must be less than 500 characters');
    });
});
