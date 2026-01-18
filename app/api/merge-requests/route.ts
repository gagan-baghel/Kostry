// File: app/api/merge-requests/route.ts
// Purpose: Retrieves merge request data for a user, filtered by story, status, or submitter.
// Working: Authenticates user, builds query based on parameters, populates related fields, and returns formatted results.
// Used by: Dashboard and merge request management UI.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import MergeRequest from '@/lib/models/MergeRequest';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';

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
        const submitter = searchParams.get('submitter');


        const query: any = {};

        // Apply filters if provided
        if (status) query.status = status;
        if (storyId) query.story = storyId;
        if (submitter) query.submitter = submitter;

        // If no specific story or submitter is requested, return the user's "Dashboard" view
        // matching either stories they own (Incoming) or requests they sent (Outgoing)
        if (!storyId && !submitter) {
            // Find stories owned by the user
            const userStories = await Story.find({ author: user._id }).select('_id');
            const userStoryIds = userStories.map((s: any) => s._id);

            query.story = { $in: userStoryIds }; // Incoming requests only (I am the author)
        }

        const mergeRequests = await MergeRequest.find(query)
            .populate('chapter')
            .populate('targetParent', 'branchId title chapterNumber')
            .populate('submitter', 'username displayName avatar')
            .populate({
                path: 'chapter',
                populate: {
                    path: 'author',
                    select: 'username displayName avatar',
                },
            })
            .populate('story', 'title _id') // Ensure story title is populated for dashboard
            .sort({ createdAt: -1 })
            .lean();

        // Transform data to match frontend expectations
        const formattedRequests = mergeRequests.map((mr: any) => ({
            ...mr,
            contributor: mr.submitter,
            parentChapter: mr.targetParent,
            proposedChapter: mr.chapter
        }));

        return NextResponse.json({ mergeRequests: formattedRequests });
    } catch (error: any) {
        console.error('Get merge requests error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch merge requests' },
            { status: 500 }
        );
    }
}
