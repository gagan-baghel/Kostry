/* eslint-disable no-console */
require('next/dist/server/require-hook');

const connectDB = require('../lib/mongodb').default;
const Chapter = require('../lib/models/Chapter').default;
const normalizeTitle = require('../lib/utils/normalize-title').normalizeTitle;

async function backfill() {
  console.log('Backfilling titleNormalized for chapters...');
  await connectDB();

  const cursor = Chapter.find({
    $or: [
      { titleNormalized: { $exists: false } },
      { titleNormalized: null },
      { titleNormalized: '' },
    ],
  })
    .select('_id title')
    .lean()
    .cursor();

  const ops = [];
  let count = 0;

  for await (const doc of cursor) {
    const normalized = normalizeTitle(doc.title || '');
    if (!normalized) continue;
    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: { titleNormalized: normalized } },
      },
    });
    count += 1;

    if (ops.length >= 500) {
      await Chapter.bulkWrite(ops);
      ops.length = 0;
    }
  }

  if (ops.length > 0) {
    await Chapter.bulkWrite(ops);
  }

  console.log(`Backfill complete. Updated ${count} chapter(s).`);
}

backfill()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Backfill failed:', error);
    process.exit(1);
  });
