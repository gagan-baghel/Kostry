import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import { getAuthUser } from '@/lib/middleware/auth';
import { isValidObjectId } from '@/lib/api/validation';
import { normalizeTitle } from '@/lib/utils/normalize-title';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
    try {
        // Called per keystroke by the contribute form; each call is a regex
        // lookup against the chapter collection.
        const limited = await rateLimitGuard(
            request,
            { key: 'chapters:validate-title', limit: 60, windowMs: 60_000 },
            'Too many title checks. Please slow down.'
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
        const parentChapterId = searchParams.get('parentChapterId');
        const title = searchParams.get('title')?.trim();

        if (!storyId || !title || title.length > 200) {
            return NextResponse.json(
                { error: 'Story ID and title are required' },
                { status: 400 }
            );
        }
        if (!isValidObjectId(storyId)) {
            return NextResponse.json({ error: 'Story ID is invalid' }, { status: 400 });
        }
        if (parentChapterId && !isValidObjectId(parentChapterId)) {
            return NextResponse.json({ error: 'Parent chapter ID is invalid' }, { status: 400 });
        }
        if (parentChapterId) {
            const parent = await Chapter.findById(parentChapterId).select('isArchived').lean();
            if (parent?.isArchived) {
                return NextResponse.json(
                    { error: 'Parent chapter is archived' },
                    { status: 409 }
                );
            }
        }

        const existing = await Chapter.findOne({
            story: storyId,
            parentChapter: parentChapterId ? parentChapterId : null,
            // The same key creation checks (and the unique index enforces).
            titleNormalized: normalizeTitle(title),
        }).lean();

        if (existing) {
            return NextResponse.json(
                { error: 'A chapter with this title already exists under the same parent' },
                { status: 409 }
            );
        }

        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error('Validate chapter title error:', error);
        return NextResponse.json(
            { error: 'Failed to validate chapter title' },
            { status: 500 }
        );
    }
}
