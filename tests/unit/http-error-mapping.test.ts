import { describe, expect, it } from 'vitest';
import { HttpError } from '@/lib/api/transaction';
import { handleApiError } from '@/lib/api/handle-api-error';

/**
 * Guards inside a route (and inside a transaction callback) say what the caller
 * should see by throwing. If handleApiError ever stops honouring that, every one
 * of those guards silently degrades to a 500 — a 403 would read as an outage.
 */
describe('handleApiError', () => {
    it('honours the status a guard threw', async () => {
        const res = handleApiError(new HttpError(403, 'Not authorized to delete this chapter'), 'fallback');

        expect(res.status).toBe(403);
        await expect(res.json()).resolves.toEqual({ error: 'Not authorized to delete this chapter' });
    });

    it('maps a duplicate-title conflict to 409, not 400 or 500', async () => {
        const res = handleApiError(
            new HttpError(409, 'A chapter with this title already exists under the same parent'),
            'fallback',
        );

        expect(res.status).toBe(409);
    });

    it('still maps mongoose and parse failures', async () => {
        expect(handleApiError(new SyntaxError('bad json'), 'fallback').status).toBe(400);
        expect(handleApiError({ name: 'CastError' }, 'fallback').status).toBe(400);
        expect(handleApiError({ code: 11000 }, 'fallback').status).toBe(409);
    });

    it('falls back to 500 for anything unrecognised', async () => {
        const res = handleApiError(new Error('boom'), 'Failed to delete chapter');

        expect(res.status).toBe(500);
        await expect(res.json()).resolves.toEqual({ error: 'Failed to delete chapter' });
    });
});
