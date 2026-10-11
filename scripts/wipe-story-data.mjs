// Deletes all story/chapter content from the configured database.
// Leaves users, follows, notifications, moderation and audit history alone.
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI is not set');

const dbName = process.env.MONGODB_DB?.trim();
if (!dbName) throw new Error('Set MONGODB_DB explicitly before inspecting or deleting data');
const dryRun = !process.argv.includes('--yes');
if (!dryRun && !process.argv.includes(`--confirm-db=${dbName}`)) {
    throw new Error(`Deletion requires --yes --confirm-db=${dbName}`);
}
if (!dryRun && (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production')) {
    throw new Error('This utility refuses destructive operations in production');
}

const targets = [
    ['chapters', {}],
    ['stories', {}],
    ['mergerequests', {}],
    ['comments', {}],
    ['commentvotes', {}],
    ['likes', {}],
    ['bookmarks', {}],
    ['storyinteractions', {}],
    ['reports', { subjectType: { $in: ['story', 'chapter', 'comment'] } }],
];

await mongoose.connect(uri, dbName ? { dbName } : undefined);
const db = mongoose.connection.db;
console.log(`database: ${db.databaseName}`);

for (const [collection, filter] of targets) {
    if (dryRun) {
        const n = await db.collection(collection).countDocuments(filter);
        console.log(`would delete ${n} from ${collection}`);
    } else {
        const { deletedCount } = await db.collection(collection).deleteMany(filter);
        console.log(`deleted ${deletedCount} from ${collection}`);
    }
}

if (dryRun) console.log(`\ndry run — deletion requires --yes --confirm-db=${dbName}`);
await mongoose.disconnect();
