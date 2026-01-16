/**
 * Database Migration Script: Fix Negative Like Counts
 * 
 * This script fixes any negative like counts in the database by:
 * 1. Finding all chapters with negative like counts
 * 2. Resetting them to 0
 * 3. Finding all stories with negative like counts
 * 4. Resetting them to 0
 */

import dotenv from 'dotenv';
import { resolve } from 'path';
import mongoose from 'mongoose';

// Load environment variables from .env
dotenv.config({ path: resolve(process.cwd(), '.env') });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
    console.error('❌ MONGODB_URI is not defined in .env file');
    process.exit(1);
}

// Define schemas inline to avoid circular dependency issues
const ChapterSchema = new mongoose.Schema({
    stats: {
        likes: { type: Number, default: 0, min: 0 },
        reads: { type: Number, default: 0, min: 0 },
        continuations: { type: Number, default: 0, min: 0 },
    }
}, { strict: false });

const StorySchema = new mongoose.Schema({
    stats: {
        totalChapters: { type: Number, default: 0, min: 0 },
        totalBranches: { type: Number, default: 0, min: 0 },
        totalReads: { type: Number, default: 0, min: 0 },
        totalLikes: { type: Number, default: 0, min: 0 },
    }
}, { strict: false });

const Chapter = mongoose.models.Chapter || mongoose.model('Chapter', ChapterSchema);
const Story = mongoose.models.Story || mongoose.model('Story', StorySchema);

async function fixNegativeLikes() {
    try {
        console.log('🔌 Connecting to database...');
        await mongoose.connect(MONGODB_URI!);
        console.log('✅ Connected to database');

        // Fix negative likes in chapters
        console.log('\n📖 Checking chapters for negative likes...');
        const chaptersWithNegativeLikes = await Chapter.find({
            'stats.likes': { $lt: 0 }
        });

        console.log(`Found ${chaptersWithNegativeLikes.length} chapters with negative likes`);

        if (chaptersWithNegativeLikes.length > 0) {
            chaptersWithNegativeLikes.forEach((chapter: any) => {
                console.log(`  - Chapter ${chapter._id}: ${chapter.stats.likes} likes`);
            });

            const chapterResult = await Chapter.updateMany(
                { 'stats.likes': { $lt: 0 } },
                { $set: { 'stats.likes': 0 } }
            );
            console.log(`✅ Fixed ${chapterResult.modifiedCount} chapters`);
        }

        // Fix negative likes in stories
        console.log('\n📚 Checking stories for negative likes...');
        const storiesWithNegativeLikes = await Story.find({
            'stats.totalLikes': { $lt: 0 }
        });

        console.log(`Found ${storiesWithNegativeLikes.length} stories with negative likes`);

        if (storiesWithNegativeLikes.length > 0) {
            storiesWithNegativeLikes.forEach((story: any) => {
                console.log(`  - Story ${story._id}: ${story.stats.totalLikes} likes`);
            });

            const storyResult = await Story.updateMany(
                { 'stats.totalLikes': { $lt: 0 } },
                { $set: { 'stats.totalLikes': 0 } }
            );
            console.log(`✅ Fixed ${storyResult.modifiedCount} stories`);
        }

        console.log('\n✨ Migration completed successfully!');
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('❌ Migration failed:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
}

// Run the migration
fixNegativeLikes();
