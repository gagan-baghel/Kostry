import { afterEach, describe, expect, it } from 'vitest';
import { getDbName } from '@/lib/mongodb';

// NODE_ENV is typed readonly by Next's ambient types; writing it is fine at
// runtime and is the only way to exercise the production branch.
const env = process.env as Record<string, string | undefined>;
const original = { db: env.MONGODB_DB, env: env.NODE_ENV };

afterEach(() => {
    env.MONGODB_DB = original.db;
    env.NODE_ENV = original.env;
});

function withEnv(nodeEnv: string, dbName?: string) {
    env.NODE_ENV = nodeEnv;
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
});
