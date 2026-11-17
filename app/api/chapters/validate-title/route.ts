// File: app/api/chapters/validate-title/route.ts
// Purpose: Tells the contribute form whether a chapter title is free under the chosen parent (409 when taken).
// Used by: The contribute page, as the author types.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId } from '@/lib/api/validation';
import { API_LIMITS } from '@/lib/api/schemas';
import { rateLimitGuard } from '@/lib/rate-limit';
import { assertTitleAvailable } from '@/lib/services/ChapterService';

export async function GET(request: NextRequest) {
    try {
        // Called per keystroke by the contribute form.
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:validate-title', limit: 60, windowMs: 60_000 },
            'Too many title checks. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        await requireAuthUser(request);

        const { searchParams } = new URL(request.url);
        const storyId = searchParams.get('storyId');
        const parentChapterId = searchParams.get('parentChapterId');
        const title = searchParams.get('title')?.trim();

        if (!storyId || !title || title.length > API_LIMITS.story.chapterTitleMax) {
            throw new HttpError(400, 'Story ID and title are required');
        }
        if (!isValidObjectId(storyId)) throw new HttpError(400, 'Story ID is invalid');
        if (parentChapterId && !isValidObjectId(parentChapterId))
            throw new HttpError(400, 'Parent chapter ID is invalid');

        await assertTitleAvailable(storyId, parentChapterId || null, title);
        return NextResponse.json({ ok: true });
    } catch (error) {
        return handleApiError(error, 'Failed to validate chapter title');
    }
}
