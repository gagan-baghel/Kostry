import { afterEach, describe, expect, it, vi } from 'vitest';
import { log, redact } from '@/lib/log';

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
});

describe('redact', () => {
    it('masks secrets and PII by key, at any depth', () => {
        expect(redact({ email: 'reader@example.com', nested: { token: 'abcdef123', ok: 1 } })).toEqual({
            email: 're***om',
            nested: { token: 'ab***23', ok: 1 },
        });
    });
    it('serializes errors with their code', () => {
        const error = Object.assign(new Error('dup'), { code: 11000 });
        expect(redact(error)).toMatchObject({ name: 'Error', message: 'dup', code: 11000 });
    });
});

describe('log', () => {
    it('writes one JSON line and drops levels below LOG_LEVEL', () => {
        vi.stubEnv('LOG_LEVEL', 'warn');
        const info = vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        log.info('skipped');
        log.error('api.failed', { route: '/x' });
        expect(info).not.toHaveBeenCalled();
        expect(JSON.parse(error.mock.calls[0][0] as string)).toMatchObject({
            level: 'error',
            event: 'api.failed',
            route: '/x',
        });
    });
});
