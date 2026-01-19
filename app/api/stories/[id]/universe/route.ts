import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();

        const params = await context.params;
        const { id } = params;
        const mongoose = await import('mongoose');

        let storyId = id;
        if (!mongoose.isValidObjectId(id)) {
            const story = await Story.findOne({ slug: id }).select('_id');
            if (story) {
                storyId = story._id.toString();
            } else {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
        }

        // Fetch all chapters for the story
        const allChapters = await Chapter.find({ story: storyId })
            .populate('author', 'username displayName')
            .populate('rejectionMetadata.rejectedBy', 'username displayName')
            .sort({ chapterNumber: 1, createdAt: 1 })
            .lean();

        // Sanitize legacy 'independent' branch types to 'fanfiction'
        allChapters.forEach((ch: any) => {
            if (ch.branchType === 'independent') {
                ch.branchType = 'fanfiction';
            }
        });

        // Group chapters by branch type for statistics
        const groupedByType = {
            canonical: allChapters.filter(ch => ch.branchType === 'canonical'),
            fanfiction: allChapters.filter(ch => ch.branchType === 'fanfiction'),
            rejected: allChapters.filter(ch => ch.branchType === 'rejected'),
            pending: allChapters.filter(ch => ch.branchType === 'pending'),
        };

        const stats = {
            total: allChapters.length,
            canonical: groupedByType.canonical.length,
            fanfiction: groupedByType.fanfiction.length,
            rejected: groupedByType.rejected.length,
            pending: groupedByType.pending.length,
        };

        return NextResponse.json({
            chapters: allChapters,
            groupedByType,
            stats,
        });
    } catch (error: any) {
        console.error('Get universe chapters error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch universe data' },
            { status: 500 }
        );
    }
}
