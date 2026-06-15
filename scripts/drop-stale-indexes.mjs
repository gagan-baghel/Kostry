/**
 * Drop orphaned MongoDB indexes left behind by removed features.
 *
 * Mongoose only *creates* indexes declared in the current schema; it never
 * drops indexes for fields that no longer exist. The old Clerk-based auth left a
 * `clerkUserId_1` UNIQUE (non-sparse) index on `users`. Because the current
 * schema has no `clerkUserId` field, every user is written with the field
 * absent/null, and a unique non-sparse index rejects the *second* such document
 * with E11000 — which silently breaks the second-and-later Google signups in
 * production.
 *
 * Run once per environment after deploying the Google-auth migration:
 *   node scripts/drop-stale-indexes.mjs
 *
 * Safe to run repeatedly: missing indexes are skipped.
 */
import mongoose from 'mongoose';

const STALE_INDEXES = [
    { collection: 'users', index: 'clerkUserId_1' },
];

async function main() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        console.error('MONGODB_URI is required');
        process.exit(1);
    }

    await mongoose.connect(uri);
    const db = mongoose.connection.db;

    for (const { collection, index } of STALE_INDEXES) {
        const exists = (await db.collection(collection).indexes()).some((i) => i.name === index);
        if (!exists) {
            process.stdout.write(`• ${collection}.${index}: not present, skipping\n`);
            continue;
        }
        await db.collection(collection).dropIndex(index);
        process.stdout.write(`✓ ${collection}.${index}: dropped\n`);
    }

    await mongoose.disconnect();
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});
