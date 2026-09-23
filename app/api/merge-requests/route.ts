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
import { rateLimitGuard } from '@/lib/rate-limit';
import { takePage } from '@/lib/api/paginate';

// Without a bound this handler returns every merge request the user has ever
// been party to, each one carrying four populated documents. A page fixes that,
// and the cursor keeps the older ones reachable — a reviewer should never have
// to resolve a request in order to see what is behind it.
const MERGE_REQUEST_PAGE_SIZE = 100;

export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'merge-requests:list', limit: 60, windowMs: 60_000 },
            'Too many requests. Please slow down.'
        );
        if (limited) return limited;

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
        const cursor = searchParams.get('cursor');

        if (storyId && !isValidObjectId(storyId)) {
            return NextResponse.json({ error: 'storyId is invalid' }, { status: 400 });
        }
        if (submitter && !isValidObjectId(submitter)) {
            return NextResponse.json({ error: 'submitter is invalid' }, { status: 400 });
        }
        if (cursor && !isValidObjectId(cursor)) {
            return NextResponse.json({ error: 'cursor is invalid' }, { status: 400 });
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
            // distinct() returns the ids directly. find().select('_id') hydrated a full
            // Mongoose document per row only to read one field back off it, and these two
            // queries grow with everything the user has ever written.
            // 1. Get all stories where user is author (for legacy/canonical support)
            const userStoryIds = await Story.distinct('_id', { author: user._id });

            // 2. Get all chapters where user is explicitly set as branchOwner (for fanfiction support)
            const userChapterIds = await Chapter.distinct('_id', { branchOwner: user._id });

            // 3. Combine queries:
            // either the MR targets a chapter I explicitly own
            // OR the MR targets a story I own (fallback/canonical default)
            // OR I submitted it (outgoing: my own pitches and how they went)
            query.$or = [
                { targetParent: { $in: userChapterIds } },
                { story: { $in: userStoryIds } },
                { submitter: user._id },
            ];
        }

        // Applied to the page only, never to `query` itself: the counts aggregation
        // below reuses `query`, and a cursor folded into it would make the tab
        // counts shrink with every page the reader loads.
        const pageQuery = cursor ? { ...query, _id: { $lt: cursor } } : query;

        const mergeRequests = await MergeRequest.find(pageQuery)
            .populate({
                path: 'chapter',
                select: 'title slug story content chapterNumber author',
                populate: {
                    path: 'author',
                    select: 'username displayName avatar',
                },
            })
            .populate('targetParent', 'branchId title chapterNumber slug branchOwner')
            .populate('submitter', 'username displayName avatar')
            .populate({
                path: 'story',
                select: 'title _id author',
                populate: {
                    path: 'author',
                    select: '_id username displayName',
                },
            })
            .sort({ _id: -1 })
            .limit(MERGE_REQUEST_PAGE_SIZE + 1)
            .lean();

        // Cursor comes from the raw page, not from filteredRequests below: a page
        // whose rows are all filtered out still has to yield one, or the list ends
        // early and the rest becomes unreachable.
        const { pageDocs, hasMore, nextCursor } = takePage(mergeRequests, MERGE_REQUEST_PAGE_SIZE);

        // Transform data to match frontend expectations
        const formattedRequests = pageDocs.map((mr: any) => ({
            ...mr,
            contributor: mr.submitter,
            parentChapter: mr.targetParent,
            proposedChapter: mr.chapter,
            // Only the parent's owner decides; the accept/reject routes enforce
            // the same rule. The UI shows the buttons only when this is true.
            canReview: mr.status === 'pending' && mr.targetParent?.branchOwner?.toString() === userId,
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

        return NextResponse.json({ mergeRequests: filteredRequests, counts, hasMore, nextCursor }, {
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
