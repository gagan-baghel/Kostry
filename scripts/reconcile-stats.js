/* eslint-disable no-console */
require('next/dist/server/require-hook');

const connectDB = require('../lib/mongodb').default;
const Story = require('../lib/models/Story').default;
const Chapter = require('../lib/models/Chapter').default;
const Like = require('../lib/models/Like').default;
const Comment = require('../lib/models/Comment').default;

async function reconcile() {
  console.log('Starting stats reconciliation...');
  await connectDB();

  const stories = await Story.find().select('_id').lean();
  const storyIds = stories.map((s) => s._id.toString());

  // Chapter counts by story + branchType
  const chapterCounts = await Chapter.aggregate([
    {
      $group: {
        _id: { story: '$story', branchType: '$branchType' },
        count: { $sum: 1 },
      },
    },
  ]);

  const storyChapterStats = new Map();
  for (const item of chapterCounts) {
    const storyId = item._id.story.toString();
    const branchType = item._id.branchType;
    const entry = storyChapterStats.get(storyId) || {
      totalChapters: 0,
      fanOrRejected: 0,
    };

    if (branchType !== 'pending') {
      entry.totalChapters += item.count;
    }
    if (branchType === 'fanfiction' || branchType === 'rejected') {
      entry.fanOrRejected += item.count;
    }

    storyChapterStats.set(storyId, entry);
  }

  // Story likes
  const storyLikes = await Like.aggregate([
    { $match: { targetType: 'story' } },
    { $group: { _id: '$target', count: { $sum: 1 } } },
  ]);
  const storyLikeMap = new Map(
    storyLikes.map((l) => [l._id.toString(), l.count])
  );

  // Chapter likes
  const chapterLikes = await Like.aggregate([
    { $match: { targetType: 'chapter' } },
    { $group: { _id: '$target', count: { $sum: 1 } } },
  ]);
  const chapterLikeMap = new Map(
    chapterLikes.map((l) => [l._id.toString(), l.count])
  );

  // Chapter comments
  const chapterComments = await Comment.aggregate([
    { $match: { targetType: 'chapter' } },
    { $group: { _id: '$targetId', count: { $sum: 1 } } },
  ]);
  const chapterCommentMap = new Map(
    chapterComments.map((c) => [c._id.toString(), c.count])
  );

  const storyOps = [];
  for (const storyId of storyIds) {
    const stats = storyChapterStats.get(storyId) || {
      totalChapters: 0,
      fanOrRejected: 0,
    };
    const totalBranches = stats.totalChapters > 0 ? 1 + stats.fanOrRejected : 0;
    const totalLikes = storyLikeMap.get(storyId) || 0;

    storyOps.push({
      updateOne: {
        filter: { _id: storyId },
        update: {
          $set: {
            'stats.totalChapters': stats.totalChapters,
            'stats.totalBranches': totalBranches,
            'stats.totalLikes': totalLikes,
          },
        },
      },
    });
  }

  if (storyOps.length > 0) {
    await Story.bulkWrite(storyOps);
  }

  const chapters = await Chapter.find().select('_id').lean();
  const chapterOps = [];
  for (const chapter of chapters) {
    const chapterId = chapter._id.toString();
    chapterOps.push({
      updateOne: {
        filter: { _id: chapterId },
        update: {
          $set: {
            'stats.likes': chapterLikeMap.get(chapterId) || 0,
            'stats.comments': chapterCommentMap.get(chapterId) || 0,
          },
        },
      },
    });
  }

  if (chapterOps.length > 0) {
    await Chapter.bulkWrite(chapterOps);
  }

  console.log('Stats reconciliation complete.');
}

reconcile()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Reconciliation failed:', error);
    process.exit(1);
  });
