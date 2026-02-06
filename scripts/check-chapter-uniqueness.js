/* eslint-disable no-console */
require('next/dist/server/require-hook');

const connectDB = require('../lib/mongodb').default;
const Chapter = require('../lib/models/Chapter').default;

async function check() {
  console.log('Checking chapter uniqueness constraints...');
  await connectDB();

  const titleDuplicates = await Chapter.aggregate([
    {
      $match: {
        titleNormalized: { $type: 'string', $ne: '' },
      },
    },
    {
      $group: {
        _id: {
          story: '$story',
          parentChapter: '$parentChapter',
          titleNormalized: '$titleNormalized',
        },
        count: { $sum: 1 },
        ids: { $push: '$_id' },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  const slugDuplicates = await Chapter.aggregate([
    {
      $group: {
        _id: {
          story: '$story',
          slug: '$slug',
        },
        count: { $sum: 1 },
        ids: { $push: '$_id' },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  if (titleDuplicates.length === 0) {
    console.log('No duplicate titles under the same parent.');
  } else {
    console.log('Duplicate titles found (story + parentChapter + titleNormalized):');
    for (const item of titleDuplicates) {
      console.log(
        `- story=${item._id.story} parent=${item._id.parentChapter} title="${item._id.titleNormalized}" count=${item.count} ids=${item.ids.join(',')}`
      );
    }
  }

  if (slugDuplicates.length === 0) {
    console.log('No duplicate slugs within the same story.');
  } else {
    console.log('Duplicate slugs found (story + slug):');
    for (const item of slugDuplicates) {
      console.log(
        `- story=${item._id.story} slug="${item._id.slug}" count=${item.count} ids=${item.ids.join(',')}`
      );
    }
  }
}

check()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Uniqueness check failed:', error);
    process.exit(1);
  });
