import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();
        const { id } = await params;

        // Get all chapters for this story
        const chapters = await Chapter.find({ story: id })
            .populate('author', 'username displayName avatar')
            .lean();

        if (chapters.length === 0) {
            return NextResponse.json({
                nodes: [],
                edges: [],
            });
        }

        // Build nodes
        const nodes = chapters.map((chapter) => ({
            id: chapter._id.toString(),
            branchId: chapter.branchId,
            title: chapter.title,
            type: chapter.branchType,
            author: chapter.author,
            stats: chapter.stats,
            chapterNumber: chapter.chapterNumber,
        }));

        // Build edges
        const edges = chapters
            .filter((chapter) => chapter.parentChapter)
            .map((chapter) => ({
                from: chapter.parentChapter!.toString(),
                to: chapter._id.toString(),
                type: chapter.branchType,
            }));

        return NextResponse.json({
            nodes,
            edges,
        });
    } catch (error: any) {
        console.error('Get story tree error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch story tree' },
            { status: 500 }
        );
    }
}
