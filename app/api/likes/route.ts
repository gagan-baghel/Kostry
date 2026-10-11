import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { handleApiError } from '@/lib/api/handle-api-error';
import { rateLimitGuard } from '@/lib/rate-limit';
import { isValidObjectId } from '@/lib/api/validation';
import { readJsonObject } from '@/lib/api/read-json';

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
