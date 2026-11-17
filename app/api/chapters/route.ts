// File: app/api/chapters/route.ts
// Purpose: Creates every chapter after chapter 1 (chapter 1 is created together with its story).
// Working: Validates input here, then ChapterCreationService.createChapter picks the path:
//   - story author  -> canonical chapter, published immediately
//   - contributor   -> pending chapter + merge request for the author to review
//   - contributor   -> fan-fiction chapter, published immediately under their own ownership
// Used by: The contribute page.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { requireAuthUser } from '@/lib/middleware/auth';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { isValidObjectId, validateStringField } from '@/lib/api/validation';
import { normalizeUnicode } from '@/lib/utils/unicode';
import { rateLimitGuard } from '@/lib/rate-limit';
import { revalidateChapter } from '@/lib/cache-tags';
import { createChapter, getChapterWithAuthor, type CreateChapterInput } from '@/lib/services/ChapterCreationService';
import { API_LIMITS } from '@/lib/api/schemas';

function parseCreateChapterBody(body: Record<string, unknown>): CreateChapterInput {
    const { storyId, parentChapterId, title, content, submitForMerge, branchType } = body;
    if (typeof storyId !== 'string' || !isValidObjectId(storyId)) {
        throw new HttpError(400, 'Story ID is invalid');
    }
    // Chapter 1 only ever comes into existence with its story (POST
    // /api/stories), and it cannot be deleted. Everything created here
    // continues an existing chapter, so a parent is mandatory.
    if (typeof parentChapterId !== 'string' || !isValidObjectId(parentChapterId)) {
        throw new HttpError(400, 'Choose the chapter you are continuing from');
    }
    const titleCheck = validateStringField(typeof title === 'string' ? normalizeUnicode(title) : title, {
        field: 'Title',
        max: API_LIMITS.story.chapterTitleMax,
    });
    if (!titleCheck.ok) throw new HttpError(400, titleCheck.error);
    const contentCheck = validateStringField(typeof content === 'string' ? normalizeUnicode(content) : content, {
        field: 'Content',
        max: API_LIMITS.story.chapterContentMax,
    });
    if (!contentCheck.ok) throw new HttpError(400, contentCheck.error);
    if (submitForMerge !== undefined && typeof submitForMerge !== 'boolean') {
        throw new HttpError(400, 'submitForMerge must be a boolean');
    }
    if (branchType !== undefined && branchType !== 'canonical' && branchType !== 'fanfiction') {
        throw new HttpError(400, 'branchType must be canonical or fanfiction');
    }
    return {
        storyId,
        parentChapterId,
        title: titleCheck.value,
        content: contentCheck.value,
        submitForMerge,
        branchType,
    };
}

export async function POST(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:create', limit: 20, windowMs: 60_000 },
            'Too many chapter submissions. Please slow down.',
        );
        if (limited) return limited;

        await connectDB();
        const user = await requireAuthUser(request);
        const input = parseCreateChapterBody(await readJsonObject(request));

        const { chapterId, story, extra } = await createChapter(input, user);
        const chapter = await getChapterWithAuthor(chapterId);
        revalidateChapter({ storyId: story._id.toString(), storySlug: story.slug, chapterSlug: chapter?.slug });

        return NextResponse.json({ chapter, ...extra }, { status: 201 });
    } catch (error) {
        return handleApiError(error, 'Failed to create chapter');
    }
}
