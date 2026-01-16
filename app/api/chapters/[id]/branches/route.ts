import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import MergeRequest from '@/lib/models/MergeRequest';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    try {
        await connectDB();
        const { isValidObjectId } = await import('mongoose');

        // Support both ID and slug lookup
        const query = isValidObjectId(id)
            ? { _id: id }
            : { slug: id };

        const chapter = await Chapter.findOne(query);

        if (!chapter) {
            return NextResponse.json(
                { error: 'Chapter not found' },
                { status: 404 }
            );
        }

        // Get all children using the resolved chapter's _id
        const allChildren = await Chapter.find({ parentChapter: chapter._id })
            .populate('author', 'username displayName avatar')
            .lean();

        // Separate by type
        const canonical = allChildren.filter(c => c.branchType === 'canonical');
        const fanfiction = allChildren.filter(c => c.branchType === 'fanfiction');
        const pending = allChildren.filter(c => c.branchType === 'pending');

        // Get merge requests for pending chapters
        const pendingWithVotes = await Promise.all(
            pending.map(async (ch) => {
                const mergeRequest = await MergeRequest.findOne({
                    chapter: ch._id,
                    status: 'pending',
                }).lean();

                return {
                    ...ch,
                    mergeRequest,
                };
            })
        );

        return NextResponse.json({
            canonical,
            fanfiction,
            pending: pendingWithVotes,
        });
    } catch (error: any) {
        console.error('Get branches error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch branches' },
            { status: 500 }
        );
    }
}
