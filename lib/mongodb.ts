import mongoose, { type ConnectOptions } from 'mongoose';
import { log } from '@/lib/log';

type MongooseCache = {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
};

declare global {
    var mongoose: MongooseCache | undefined;
}

/**
 * Global is used here to maintain a cached connection across hot reloads
 * in development. This prevents connections growing exponentially
 * during API Route usage.
 */
const globalWithMongoose = globalThis as typeof globalThis & { mongoose?: MongooseCache };
const cached: MongooseCache = globalWithMongoose.mongoose ?? { conn: null, promise: null };
globalWithMongoose.mongoose = cached;

function getMongoUri(): string {
    const raw = process.env.MONGODB_URI;
    if (!raw) {
        throw new Error('Please define the MONGODB_URI environment variable');
    }

    const uri = raw.trim();
    if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
        throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://');
    }
    if (/\s/.test(uri)) {
        throw new Error('MONGODB_URI must not contain whitespace');
    }
    return uri;
}

/**
 * Which database to use inside the cluster.
 *
 * A connection string with no path — `mongodb+srv://host/` — silently lands in
 * Mongoose's default database, which is literally named `test`. That is how
 * this app's collections ended up there: real data in a database whose name
 * invites destructive scratch scripts, with no separation between local
 * development and production on the same cluster.
 *
 * `MONGODB_DB` makes the target explicit and overrides whatever the URI path
 * says, so the two can never disagree.
 *
 * In production the variable is REQUIRED. A warning was not enough: the
 * ambiguous case is invisible in a serverless log and the failure it protects
 * against — a scratch script run against the database named `test` — destroys
 * real data. Refusing to connect turns a silent hazard into an obvious one.
 *
 * Deliberately NOT defaulted to a "nicer" name. Whichever database currently
 * holds the data is the only correct value, and guessing would point a live
 * deployment at an empty database, which looks exactly like total data loss.
 */
/**
 * Whether this is a real production deployment.
 *
 * NOT `NODE_ENV === 'production'`: Next sets that for every build and every
 * server runtime, preview deployments included, so it cannot tell a preview
 * apart from the live site. Vercel's VERCEL_ENV can ('production' | 'preview' |
 * 'development'). Off Vercel there is no such signal and NODE_ENV is the best
 * available fallback, which also keeps local builds and tests behaving as
 * before. next.config.mjs repeats this check because it is evaluated before
 * this module can be imported.
 */
export function isProductionDeployment(): boolean {
    return process.env.VERCEL_ENV ? process.env.VERCEL_ENV === 'production' : process.env.NODE_ENV === 'production';
}

export function getDbName(): string | undefined {
    const name = process.env.MONGODB_DB?.trim();
    if (name) return name;

    if (isProductionDeployment()) {
        throw new Error(
            'MONGODB_DB must be set in production. Without it Mongoose falls back to ' +
                "the database literally named 'test'. Set it to the database that already " +
                'holds your data — check the cluster before choosing, because setting it to ' +
                'a new name points this deployment at an empty database.',
        );
    }

    return undefined;
}

function warnIfDefaultDatabase(connectedDbName: string | undefined) {
    if (connectedDbName !== 'test') return;

    // Production can no longer arrive here by accident — an unset MONGODB_DB
    // throws — so `test` in production means it was named deliberately, because
    // that is where the data already lives. The remaining risk is the name
    // itself, so the nudge is to migrate rather than to set a variable.
    if (isProductionDeployment()) {
        log.warn('db.default_database_in_production', {
            note: "Production uses the database named 'test'. Nothing is broken, but plan a migration to a named database, then update MONGODB_DB.",
        });
        return;
    }

    log.warn('db.default_database', {
        note: "Connected to Mongoose's fallback database 'test'. Set MONGODB_DB (or add a database to MONGODB_URI).",
    });
}

async function connectDB() {
    const MONGODB_URI = getMongoUri();

    if (cached.conn) {
        if (cached.conn.connection.readyState === 1) {
            return cached.conn;
        }
        log.warn('db.reconnecting', { readyState: cached.conn.connection.readyState });
        cached.conn = null;
        cached.promise = null;
    }

    if (!cached.promise) {
        const opts: ConnectOptions = {
            bufferCommands: false,
            // Connection pooling configuration.
            // On serverless (Vercel), each concurrent function instance keeps its own
            // pool, so total connections = maxPoolSize × live instances. A high value
            // here can exhaust the Atlas connection limit under load. Keep the default
            // small and let it be tuned per-environment without a code change.
            maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE || '5', 10),
            minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE || '0', 10),
            socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
            serverSelectionTimeoutMS: 5000, // Timeout for selecting a server
            family: 4, // Use IPv4, skip trying IPv6
            // Explicit target database. Undefined when MONGODB_DB is unset, which
            // leaves resolution to the URI path exactly as before.
            dbName: getDbName(),
        };

        cached.promise = mongoose.connect(MONGODB_URI, opts).then((m) => {
            const dbName = m.connection.db?.databaseName;
            log.info('db.connected', { database: dbName ?? 'unknown' });
            warnIfDefaultDatabase(dbName);
            return m;
        });
    }

    try {
        cached.conn = await cached.promise;
    } catch (e) {
        cached.promise = null;
        log.error('db.connection_failed', { error: e });
        throw e;
    }

    return cached.conn;
}

export default connectDB;
