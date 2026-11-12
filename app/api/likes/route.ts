import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { isValidObjectId } from '@/lib/api/validation';
import { readJsonObject } from '@/lib/api/read-json';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
import { notifyOncePerDay } from '@/lib/api/notify';

/** Tell the author someone liked their work. Never for your own, once a day per liker. */
async function notifyLike(user: { _id: unknown; displayName?: string; username?: string }, chapterId?: string, storyId?: string) {
    const target: any = chapterId
        ? await Chapter.findById(chapterId).select('author title story').lean()
        : await Story.findById(storyId).select('author title').lean();
    if (!target || String(target.author) === String(user._id)) return;
    await notifyOncePerDay({
        user: target.author,
        type: chapterId ? 'chapter_liked' : 'story_liked',
        title: user.displayName || user.username || 'Someone',
        message: `liked your ${chapterId ? 'chapter' : 'story'} "${target.title}".`,
        metadata: {
            storyId: chapterId ? target.story : target._id,
            ...(chapterId ? { chapterId: target._id } : {}),
            fromUserId: user._id,
        },
    }, 'like');
}

async function updateLike(request: NextRequest, remove = false) {
    try {
        const limited = await rateLimitGuard(request, { key: 'likes:toggle', limit: 60, windowMs: 60_000 }, 'Too many like requests. Please slow down.');
        if (limited) return limited;
        const user = await getAuthUser(request);
        if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        const body = remove ? Object.fromEntries(request.nextUrl.searchParams) : await readJsonObject(request);
        const { chapterId, storyId } = body;
        if (!!chapterId === !!storyId || !isValidObjectId(chapterId || storyId)) {
            return NextResponse.json({ error: 'Provide exactly one valid chapter ID or story ID' }, { status: 400 });
        }
        if (body.liked !== undefined && typeof body.liked !== 'boolean') {
            return NextResponse.json({ error: 'liked must be a boolean' }, { status: 400 });
        }
        const liked = await EngagementService.setLike(
            String(user._id), chapterId ? 'chapter' : 'story', chapterId || storyId,
            remove ? false : body.liked
        );
        if (liked) {
            // Best-effort: a failed lookup must not turn a saved like into a 500.
            await notifyLike(user, chapterId, storyId).catch((error) => console.error('Like notification failed:', error));
        }
        return NextResponse.json({ liked, message: liked ? 'Like saved successfully' : 'Like removed successfully' });
    } catch (error: any) {
        return handleApiError(error, 'Failed to update like');
    }
}

export async function POST(request: NextRequest) {
    return updateLike(request);
}

export async function DELETE(request: NextRequest) {
    return updateLike(request, true);
}
