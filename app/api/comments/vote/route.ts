// File: app/api/comments/vote/route.ts
// Purpose: POST records an up/down vote on a comment (same vote twice retracts it) and returns the new score.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser } from '@/lib/middleware/auth';
import { readJsonObject } from '@/lib/api/read-json';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { HttpError } from '@/lib/api/transaction';
import { handleApiError } from '@/lib/api/handle-api-error';
import { voteOnComment } from '@/lib/services/CommentService';

function parseVoteValue(input: unknown): 1 | -1 | null {
    if (input === 1 || input === -1) return input;
    if (input === 'up' || input === 'UP') return 1;
    if (input === 'down' || input === 'DOWN') return -1;
    return null;
}

export async function POST(request: NextRequest) {
    try {
        // Each call writes a CommentVote and recounts the comment's score, so it
        // is limited like likes (60/min).
        const limited = await rateLimitGuard(
            request,
            { key: 'comments:vote', limit: 60, windowMs: 60_000 },
            'Too many votes. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await getAuthUser(request);
        if (!user) throw new HttpError(401, 'You must be logged in to vote.');

        const { commentId, value } = await readJsonObject(request);
        if (typeof commentId !== 'string' || !isValidObjectId(commentId))
            throw new HttpError(400, 'Comment ID is invalid.');
        const vote = parseVoteValue(value);
        if (!vote) throw new HttpError(400, 'Vote value must be up or down.');

        return NextResponse.json(await voteOnComment(commentId, vote, user));
    } catch (error) {
        // A missing or hidden comment is a 404, not a server fault.
        return handleApiError(error, 'Failed to update vote. Please try again.');
    }
}
