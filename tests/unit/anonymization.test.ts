import { describe, expect, it } from 'vitest';
import {
    getPublicUserVisibilityFilter,
    sanitizePublicAuthor,
    shouldHideUserFromPublic,
} from '@/lib/utils/anonymization';

describe('sanitizePublicAuthor', () => {
    it('preserves visible authors', () => {
        expect(
            sanitizePublicAuthor({
                _id: 'user-1',
                username: 'Marcus',
                displayName: 'Marcus Luke',
                avatar: 'https://example.com/avatar.png',
                moderation: { status: 'active', loginBlocked: false },
            }),
        ).toEqual({
            _id: 'user-1',
            username: 'Marcus',
            displayName: 'Marcus Luke',
            avatar: 'https://example.com/avatar.png',
        });
    });

    it('anonymizes authors hidden by moderation', () => {
        expect(
            sanitizePublicAuthor({
                _id: 'user-2',
                username: 'Marcus',
                displayName: 'Marcus Luke',
                avatar: 'https://example.com/avatar.png',
                moderation: { status: 'banned', loginBlocked: true },
            }),
        ).toEqual({
            _id: 'user-2',
            username: null,
            displayName: 'Anonymous',
            avatar: null,
            isAnonymous: true,
        });
    });

    it('uses explicit anonymization labels when present', () => {
        expect(
            sanitizePublicAuthor(
                {
                    _id: 'user-3',
                    username: 'alice',
                    displayName: 'Alice',
                },
                { isAnonymized: true, label: 'Guest Author' },
            ),
        ).toEqual({
            _id: 'user-3',
            username: null,
            displayName: 'Guest Author',
            avatar: null,
            isAnonymous: true,
        });
    });
});

describe('public user visibility', () => {
    it('flags hidden users correctly', () => {
        expect(
            shouldHideUserFromPublic({
                visibility: 'system',
                moderation: { status: 'active', loginBlocked: false },
            }),
        ).toBe(true);
        expect(
            shouldHideUserFromPublic({
                visibility: 'public',
                role: 'writer',
                moderation: { status: 'active', loginBlocked: false },
            }),
        ).toBe(false);
    });

    it('builds the public visibility filter used by queries', () => {
        expect(getPublicUserVisibilityFilter()).toEqual({
            role: { $ne: 'admin' },
            visibility: { $nin: ['staff-private', 'system'] },
            'moderation.status': { $nin: ['disabled', 'banned'] },
            'moderation.loginBlocked': { $ne: true },
        });
    });
});
