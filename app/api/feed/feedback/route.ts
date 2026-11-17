// File: app/api/feed/feedback/route.ts
// Purpose: Negative feedback on recommendations — "Not interested" in a story, or mute an author from your feeds.
// Working: POST records it, DELETE undoes it (query: storyId or authorId), GET lists muted authors.
// Used by: StoryCard's feedback menu in the For You feed, and the muted-authors list in settings.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { setNotInterested } from '@/lib/services/RecommendationService';
import { listMutedAuthors, markNotInterested, muteAuthor, unmuteAuthor } from '@/lib/services/FeedFeedbackService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { feedFeedbackSchema, parseOrThrow } from '@/lib/api/schemas';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { revalidateSuggestions } from '@/lib/cache-tags';

const NO_STORE = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

/** The 429 response when rate-limited, otherwise the signed-in user (401 is thrown). */
async function guard(request: NextRequest) {
    const limited = await rateLimitGuard(
        request,
        { key: 'feed:feedback', limit: 60, windowMs: 60_000 },
        'Too many requests. Please slow down.',
    );
    if (limited) return limited;
    await connectDB();
    return requireAuthUser(request);
}

export async function GET(request: NextRequest) {
    try {
        const user = await guard(request);
        if (user instanceof NextResponse) return user;
        return NextResponse.json({ mutedAuthors: await listMutedAuthors(user) }, { headers: NO_STORE });
    } catch (error) {
        return handleApiError(error, 'Failed to load muted authors');
    }
}

export async function POST(request: NextRequest) {
    try {
        const user = await guard(request);
        if (user instanceof NextResponse) return user;

        const feedback = parseOrThrow(feedFeedbackSchema, await readJsonObject(request));
        if (feedback.action === 'not_interested') {
            await markNotInterested(user, feedback.storyId);
        } else {
            await muteAuthor(user, feedback.authorId);
            revalidateSuggestions(String(user._id));
        }
        return NextResponse.json({ success: true }, { headers: NO_STORE });
    } catch (error) {
        return handleApiError(error, 'Failed to save feedback');
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const user = await guard(request);
        if (user instanceof NextResponse) return user;

        const { searchParams } = new URL(request.url);
        const storyId = searchParams.get('storyId');
        const authorId = searchParams.get('authorId');
        if (storyId && isValidObjectId(storyId)) {
            await setNotInterested(user._id, storyId, false);
        } else if (authorId && isValidObjectId(authorId)) {
            await unmuteAuthor(user, authorId);
            revalidateSuggestions(String(user._id));
        } else {
            throw new HttpError(400, 'storyId or authorId is required');
        }
        return NextResponse.json({ success: true }, { headers: NO_STORE });
    } catch (error) {
        return handleApiError(error, 'Failed to undo feedback');
    }
}
