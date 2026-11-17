import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { readJsonObject } from '@/lib/api/read-json';
import { handleApiError } from '@/lib/api/handle-api-error';

describe('JSON request validation', () => {
    it.each([null, [], true, 1, 'payload'])('rejects non-object body %j as HTTP 400', async (value) => {
        const request = new NextRequest('https://example.test/api', { method: 'POST', body: JSON.stringify(value) });
        const error = await readJsonObject(request).catch((error) => error);
        expect(handleApiError(error, 'failed').status).toBe(400);
    });
    it('preserves valid object fields', async () => {
        const request = new NextRequest('https://example.test/api', { method: 'POST', body: '{"title":"Story"}' });
        expect(await readJsonObject(request)).toEqual({ title: 'Story' });
    });
});
