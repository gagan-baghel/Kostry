import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import { EngagementService } from '@/lib/services/EngagementService';
import { isValidObjectId } from '@/lib/api/validation';
import { rateLimitGuard } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/api/handle-api-error';

const MAX_IDS = 50;

/**
 * The viewer's like/bookmark flags for a batch of stories or chapters.
 *
 * Feed pages are cached and identical for every visitor, so they cannot carry
 * personal state. The feed renders instantly from cache and then asks for the
 * viewer's flags here, once, for the whole page of cards.
 */
export async function GET(request: NextRequest) {
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'engagement:flags', limit: 120, windowMs: 60_000 },
            'Too many requests. Please slow down.',
        );
        if (limited) return limited;

        const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
        const { searchParams } = new URL(request.url);
        const type = searchParams.get('type');
        const ids = (searchParams.get('ids') || '').split(',').filter(isValidObjectId).slice(0, MAX_IDS);

        if (type !== 'story' && type !== 'chapter') {
            return NextResponse.json({ error: 'type must be story or chapter' }, { status: 400 });
        }

        const user = await getAuthUser(request);
        if (!user || ids.length === 0) {
            return NextResponse.json({ liked: [], bookmarked: [] }, { headers });
        }

        const flags = await EngagementService.getEngagementFlags(user._id.toString(), type, ids);
        return NextResponse.json(
            { liked: Array.from(flags.liked), bookmarked: Array.from(flags.bookmarked) },
            { headers },
        );
    } catch (error) {
        return handleApiError(error, 'Failed to load engagement flags');
    }
}
