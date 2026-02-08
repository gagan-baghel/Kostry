// File: app/api/merge-requests/route.ts
// Purpose: Retrieves merge request data for a user, filtered by story, status, or submitter.
// Working: Authenticates user, builds query based on parameters, populates related fields, and returns formatted results.
// Used by: Dashboard and merge request management UI.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import MergeRequest from '@/lib/models/MergeRequest';
import Story from '@/lib/models/Story';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { isValidObjectId } from '@/lib/api/validation';

export async function GET(request: NextRequest) {
    try {
        await connectDB();

        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        const storyId = searchParams.get('storyId');
        const status = searchParams.get('status');
        const includeCounts = searchParams.get('includeCounts') === '1';
        const submitter = searchParams.get('submitter');

        if (storyId && !isValidObjectId(storyId)) {
            return NextResponse.json({ error: 'storyId is invalid' }, { status: 400 });
        }
        if (submitter && !isValidObjectId(submitter)) {
            return NextResponse.json({ error: 'submitter is invalid' }, { status: 400 });
        }

        const query: any = {};
        const userId = user._id.toString();

        // Authorization guard for scoped queries
        if (storyId) {
            const story = await Story.findById(storyId).select('author').lean();
            if (!story) {
                return NextResponse.json(
                    { error: 'Story not found' },
                    { status: 404 }
                );
            }
            const isStoryAuthor = story.author?.toString() === userId;
            const isSelfSubmitter = submitter && submitter === userId;
            if (!isStoryAuthor && !isSelfSubmitter) {
                return NextResponse.json(
                    { error: 'Not authorized to view merge requests for this story' },
                    { status: 403 }
                );
            }
        } else if (submitter && submitter !== userId) {
            return NextResponse.json(
                { error: 'Not authorized to view other users\' merge requests' },
                { status: 403 }
            );
        }

        // Apply filters if provided
        if (status) {
            query.status = status;
        } else {
            // Default to core lifecycle statuses only
            query.status = { $in: ['pending', 'accepted', 'rejected'] };
        }
        if (storyId) query.story = storyId;
        if (submitter) query.submitter = submitter;

        // If no specific story or submitter is requested, return the user's "Dashboard" view
        // matching either stories they own (Incoming) or requests they sent (Outgoing)
        if (!storyId && !submitter) {
            // HYBRID QUERY: Matches both canonical story ownership AND specific branch ownership
            // 1. Get all stories where user is author (for legacy/canonical support)
            const userStories = await Story.find({ author: user._id }).select('_id');
            const userStoryIds = userStories.map((s: any) => s._id);

            // 2. Get all chapters where user is explicitly set as branchOwner (for fanfiction support)
            const userChapters = await Chapter.find({ branchOwner: user._id }).select('_id');
            const userChapterIds = userChapters.map((c: any) => c._id);

            // 3. Combine queries:
            // either the MR targets a chapter I explicitly own
            // OR the MR targets a story I own (fallback/canonical default)
            query.$or = [
                { targetParent: { $in: userChapterIds } },
                { story: { $in: userStoryIds } }
            ];
        }

        const mergeRequests = await MergeRequest.find(query)
            .populate({
                path: 'chapter',
                select: 'title slug story content chapterNumber author',
                populate: {
                    path: 'author',
                    select: 'username displayName avatar',
                },
            })
            .populate('targetParent', 'branchId title chapterNumber slug')
            .populate('submitter', 'username displayName avatar')
            .populate({
                path: 'story',
                select: 'title _id author',
                populate: {
                    path: 'author',
                    select: '_id username displayName',
                },
            })
            .sort({ createdAt: -1 })
            .lean();

        // Transform data to match frontend expectations
        const formattedRequests = mergeRequests.map((mr: any) => ({
            ...mr,
            contributor: mr.submitter,
            parentChapter: mr.targetParent,
            proposedChapter: mr.chapter
        }));

        const filteredRequests = formattedRequests.filter((mr: any) => {
            if (mr.status !== 'pending') return true;
            const submitterId = mr.submitter?._id?.toString();
            const storyAuthorId = mr.story?.author?._id?.toString();
            return submitterId === userId || storyAuthorId === userId;
        });

        let counts: Record<string, number> | undefined;
        if (includeCounts) {
            const countsQuery = { ...query };
            delete (countsQuery as any).status;
            const grouped = await MergeRequest.aggregate([
                { $match: countsQuery },
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]);
            counts = grouped.reduce<Record<string, number>>((acc, item: any) => {
                acc[item._id] = item.count;
                return acc;
            }, {});
        }

        return NextResponse.json({ mergeRequests: filteredRequests, counts }, {
            headers: {
                'Cache-Control': 'private, no-store',
                'Vary': 'Cookie',
            }
        });
    } catch (error: any) {
        console.error('Get merge requests error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch merge requests' },
            { status: 500 }
        );
    }
}
