// Deletes all story/chapter content from the configured database.
// Leaves users, follows, notifications, moderation and audit history alone.
// Usage: node scripts/wipe-story-data.mjs --yes
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI is not set');

const dbName = process.env.MONGODB_DB?.trim() || undefined;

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

const dryRun = !process.argv.includes('--yes');
for (const [collection, filter] of targets) {
    if (dryRun) {
        const n = await db.collection(collection).countDocuments(filter);
        console.log(`would delete ${n} from ${collection}`);
    } else {
        const { deletedCount } = await db.collection(collection).deleteMany(filter);
        console.log(`deleted ${deletedCount} from ${collection}`);
    }
}

if (dryRun) console.log('\ndry run — re-run with --yes to actually delete');
await mongoose.disconnect();
