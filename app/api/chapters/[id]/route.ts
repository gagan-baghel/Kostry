// File: app/api/chapters/[id]/route.ts
// Purpose: GET returns one chapter (by id or slug) with its visible continuations; PUT lets the chapter's author edit its title and text.
// Working: GET applies the signed-in viewer's visibility rules (drafts, pending submissions, archived paths). Like/bookmark state comes from /api/likes/check and /api/bookmarks/check.
// Used by: The contribute and edit pages, and PrivateChapterClient (pending/archived chapters). Public chapter pages read ChapterQueryService directly.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { getAuthUser, requireAuthUser } from '@/lib/middleware/auth';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { validateStringField } from '@/lib/api/validation';
import { API_LIMITS } from '@/lib/api/schemas';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { revalidateChapter } from '@/lib/cache-tags';
import { getChapterForViewer, updateChapter } from '@/lib/services/ChapterService';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:read', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const { id } = await context.params;
        const storyParam = new URL(request.url).searchParams.get('story');
        const result = await getChapterForViewer(id, storyParam, await getAuthUser(request));
        return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
    } catch (error) {
        return handleApiError(error, 'Failed to fetch chapter');
    }
}

function requireText(value: unknown, field: string, max: number): string {
    const check = validateStringField(typeof value === 'string' ? normalizeUnicode(value) : value, { field, max });
    if (!check.ok) throw new HttpError(400, check.error);
    return check.value;
}

export async function PUT(request: NextRequest, context: Context) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:update', limit: 20, windowMs: 60_000 },
            'Too many edits. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const body = await readJsonObject(request);
        const title = requireText(body.title, 'Title', API_LIMITS.story.chapterTitleMax);
        const content = requireText(body.content, 'Content', API_LIMITS.story.chapterContentMax);

        const { chapter, storySlug } = await updateChapter((await context.params).id, user, { title, content });
        revalidateChapter({ storyId: chapter.story.toString(), storySlug, chapterSlug: chapter.slug });

        return NextResponse.json({
            chapter: { _id: chapter._id, title: chapter.title, slug: chapter.slug, content: chapter.content },
        });
    } catch (error) {
        return handleApiError(error, 'Failed to update chapter');
    }
}
