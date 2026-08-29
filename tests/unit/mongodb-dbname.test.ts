import { afterEach, describe, expect, it } from 'vitest';
import { getDbName } from '@/lib/mongodb';

// NODE_ENV is typed readonly by Next's ambient types; writing it is fine at
// runtime and is the only way to exercise the production branch.
const env = process.env as Record<string, string | undefined>;
const original = { db: env.MONGODB_DB, env: env.NODE_ENV, vercel: env.VERCEL_ENV };

afterEach(() => {
    env.MONGODB_DB = original.db;
    env.NODE_ENV = original.env;
    env.VERCEL_ENV = original.vercel;
});

function withEnv(nodeEnv: string, dbName?: string, vercelEnv?: string) {
    env.NODE_ENV = nodeEnv;
    if (vercelEnv === undefined) delete env.VERCEL_ENV;
    else env.VERCEL_ENV = vercelEnv;
    if (dbName === undefined) delete env.MONGODB_DB;
    else env.MONGODB_DB = dbName;
    return getDbName;
}

describe('getDbName', () => {
    it('refuses to resolve a database in production when MONGODB_DB is unset', () => {
        // The failure this guards: falling through to the database literally
        // named `test`, where a scratch script would destroy real data.
        expect(() => withEnv('production')()).toThrow(/MONGODB_DB must be set in production/);
    });

    it('returns the explicit name in production', () => {
        expect(withEnv('production', 'kostry_prod')()).toBe('kostry_prod');
    });

    it('leaves resolution to the URI outside production', () => {
        expect(withEnv('development')()).toBeUndefined();
    });

    it('treats a blank value as unset', () => {
        expect(() => withEnv('production', '   ')()).toThrow(/MONGODB_DB must be set/);
        expect(withEnv('development', '   ')()).toBeUndefined();
    });

    it('trims a padded name rather than passing it through', () => {
        expect(withEnv('production', '  kostry_prod  ')()).toBe('kostry_prod');
    });

    // `next build` sets NODE_ENV=production for every build, previews included,
    // so NODE_ENV alone cannot tell a preview deployment from the live site.
    // Keying off it made every preview build fail the moment MONGODB_DB stopped
    // being available to the Preview environment.
    it('does not treat a Vercel preview as production', () => {
        expect(withEnv('production', undefined, 'preview')()).toBeUndefined();
    });

    it('still refuses a Vercel production deploy with no database name', () => {
        expect(() => withEnv('production', undefined, 'production')()).toThrow(
            /MONGODB_DB must be set in production/
        );
    });

    it('honours an explicit name on a preview without demanding one', () => {
        expect(withEnv('production', 'kostry_preview', 'preview')()).toBe('kostry_preview');
    });

    it('falls back to NODE_ENV when not running on Vercel', () => {
        expect(() => withEnv('production', undefined, undefined)()).toThrow(
            /MONGODB_DB must be set in production/
        );
    });
});
