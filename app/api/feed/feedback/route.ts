// File: app/api/feed/feedback/route.ts
// Purpose: Negative feedback on recommendations — "Not interested" in a story, or mute an author from your feeds.
// Working: POST records it, DELETE undoes it (query: storyId or authorId), GET lists muted authors.
// Used by: StoryCard's feedback menu in the For You feed, and the muted-authors list in settings.

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import Story from '@/lib/models/Story';
import { getAuthUser } from '@/lib/middleware/auth';
import { setNotInterested } from '@/lib/services/RecommendationService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { feedFeedbackSchema } from '@/lib/api/schemas';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { suggestedUsersCache, CacheKeys } from '@/lib/cache';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';

/** Plenty for real use; stops the array on the user document growing without bound. */
const MAX_MUTED_AUTHORS = 500;
const NO_STORE = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

/** The signed-in user, or the response to send instead. */
async function guard(request: NextRequest) {
    const limited = await rateLimitGuard(
        request,
        { key: 'feed:feedback', limit: 60, windowMs: 60_000 },
        'Too many requests. Please slow down.'
    );
    if (limited) return limited;

    await connectDB();
    const user = await getAuthUser(request);
    return user ?? NextResponse.json({ error: 'Authentication required' }, { status: 401 });
}

export async function GET(request: NextRequest) {
    try {
        const user = await guard(request);
        if (user instanceof NextResponse) return user;

        const muted = await User.find({ _id: { $in: user.mutedAuthors || [] } })
            .select('username displayName avatar moderation role visibility')
            .lean();
        return NextResponse.json(
            { mutedAuthors: muted.map((author: any) => sanitizePublicAuthor(author)) },
            { headers: NO_STORE }
        );
    } catch (error: any) {
        console.error('List muted authors error:', error);
        return handleApiError(error, 'Failed to load muted authors');
    }
}

export async function POST(request: NextRequest) {
    try {
        const user = await guard(request);
        if (user instanceof NextResponse) return user;

        const parsed = feedFeedbackSchema.safeParse(await request.json());
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid request body' }, { status: 400 });
        }

        if (parsed.data.action === 'not_interested') {
            const exists = await Story.exists({ _id: parsed.data.storyId, status: 'published' });
            if (!exists) return NextResponse.json({ error: 'Story not found' }, { status: 404 });
            await setNotInterested(user._id, parsed.data.storyId, true);
            return NextResponse.json({ success: true }, { headers: NO_STORE });
        }

        const authorId = parsed.data.authorId;
        if (authorId === String(user._id)) {
            return NextResponse.json({ error: 'You cannot mute yourself' }, { status: 400 });
        }
        if (!(await User.exists({ _id: authorId }))) {
            return NextResponse.json({ error: 'Author not found' }, { status: 404 });
        }

        // The size guard lives in the filter so two racing mutes can't both
        // squeeze past the cap. Already muted counts as success.
        const result = await User.updateOne(
            { _id: user._id, [`mutedAuthors.${MAX_MUTED_AUTHORS - 1}`]: { $exists: false } },
            { $addToSet: { mutedAuthors: new Types.ObjectId(authorId) } }
        );
        if (result.matchedCount === 0) {
            return NextResponse.json(
                { error: `You can mute up to ${MAX_MUTED_AUTHORS} authors. Unmute someone first.` },
                { status: 400 }
            );
        }
        await suggestedUsersCache.delete(CacheKeys.suggestedUsers(String(user._id)));
        return NextResponse.json({ success: true }, { headers: NO_STORE });
    } catch (error: any) {
        console.error('Feed feedback error:', error);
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
            return NextResponse.json({ success: true }, { headers: NO_STORE });
        }
        if (authorId && isValidObjectId(authorId)) {
            await User.updateOne({ _id: user._id }, { $pull: { mutedAuthors: new Types.ObjectId(authorId) } });
            await suggestedUsersCache.delete(CacheKeys.suggestedUsers(String(user._id)));
            return NextResponse.json({ success: true }, { headers: NO_STORE });
        }
        return NextResponse.json({ error: 'storyId or authorId is required' }, { status: 400 });
    } catch (error: any) {
        console.error('Undo feed feedback error:', error);
        return handleApiError(error, 'Failed to undo feedback');
    }
}
