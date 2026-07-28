/**
 * Test-only endpoint for bootstrapping E2E fixtures.
 *
 * SECURITY: this endpoint mints session tokens and deletes data, so it is gated
 * by THREE independent conditions, all required:
 *   1. NODE_ENV !== 'production'        (never live in a production build)
 *   2. E2E_TEST_ENDPOINTS === '1'       (explicit, opt-in enable flag)
 *   3. a constant-time match on the E2E_TEST_SECRET request header
 * When not fully enabled it 404s — it does not even reveal that it exists.
 * All writes are confined to usernames carrying the reserved e2e- prefix so a
 * misconfiguration can never touch a real account.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { createSessionToken } from '@/lib/auth/session';

const TEST_USERNAME_PREFIX = 'e2e-';

function endpointEnabled(): boolean {
    return process.env.NODE_ENV !== 'production' && process.env.E2E_TEST_ENDPOINTS === '1';
}

function secretsMatch(provided: string | null, expected: string): boolean {
    if (!provided) return false;
    // Hash both sides to fixed-length digests so the comparison is constant-time
    // regardless of input length (timingSafeEqual requires equal-length buffers).
    const a = createHash('sha256').update(provided).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
}

function guard(request: NextRequest) {
    if (!endpointEnabled()) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const secret = process.env.E2E_TEST_SECRET;
    if (!secret) {
        return NextResponse.json({ error: 'E2E_TEST_SECRET not configured' }, { status: 503 });
    }
    if (!secretsMatch(request.headers.get('x-e2e-secret'), secret)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return null;
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function POST(request: NextRequest) {
    const denied = guard(request);
    if (denied) return denied;

    try {
        return await handle(request);
    } catch (error: any) {
        // A test fixture endpoint must surface failures clearly rather than as an
        // opaque empty-body 500 (e.g. Mongoose ValidationError on a bad fixture).
        if (error?.name === 'ValidationError') {
            const first = Object.values(error.errors || {})[0] as { message?: string } | undefined;
            return NextResponse.json({ error: first?.message || 'Validation failed' }, { status: 400 });
        }
        console.error('Test setup error:', error);
        return NextResponse.json({ error: error?.message || 'Test setup failed' }, { status: 500 });
    }
}

async function handle(request: NextRequest) {
    await connectDB();
    const body = await request.json();

    if (body.action === 'create-user') {
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const displayName = typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 50) : '';
        const role = body.role ?? 'writer';
        const runId = typeof body.runId === 'string' ? body.runId.trim() : '';

        if (!username || !email || !displayName || !runId) {
            return NextResponse.json({ error: 'username, email, displayName, runId are required' }, { status: 400 });
        }
        // Confine every write to the reserved test namespace so this endpoint can
        // never create or overwrite a real account, even if misconfigured.
        if (!username.startsWith(TEST_USERNAME_PREFIX)) {
            return NextResponse.json({ error: `username must start with "${TEST_USERNAME_PREFIX}"` }, { status: 400 });
        }
        if (email.length > 200) {
            return NextResponse.json({ error: 'email is too long' }, { status: 400 });
        }
        const allowedRoles = ['writer', 'reader'];
        if (!allowedRoles.includes(role)) {
            return NextResponse.json({ error: `role must be one of: ${allowedRoles.join(', ')}` }, { status: 400 });
        }

        // Replace a prior fixture with the SAME test username only — scoped to the
        // e2e- namespace. (Never deletes by arbitrary email.)
        await User.deleteOne({ username });

        const user = await User.create({
            username,
            email,
            displayName,
            role,
            achievements: [],
            onboardingCompletedAt: new Date(),
            moderation: {
                status: 'active',
                loginBlocked: false,
                anonymizationPolicy: 'REVERSIBLE',
            },
        });

        const sessionToken = await createSessionToken(user._id.toString(), user.tokenVersion ?? 0);
        return NextResponse.json({ userId: user._id.toString(), sessionToken }, { status: 201 });
    }

    if (body.action === 'cleanup') {
        const runId = typeof body.runId === 'string' ? body.runId.trim() : '';
        if (!runId) {
            return NextResponse.json({ error: 'runId is required' }, { status: 400 });
        }
        const pattern = `^${TEST_USERNAME_PREFIX}${escapeRegex(runId)}-`;
        const result = await cascadeCleanup(pattern);
        return NextResponse.json({ cleaned: true, ...result });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

/**
 * Delete the test users matching the prefix AND every entity they authored, so a
 * shared dev/test database is left exactly as the run found it (no orphan data).
 */
async function cascadeCleanup(usernamePattern: string) {
    const users = await User.find({ username: { $regex: usernamePattern } }).select('_id').lean();
    const userIds = users.map((u: any) => u._id);
    if (userIds.length === 0) {
        return { users: 0 };
    }

    const [Story, Chapter, Comment, CommentVote, Like, Bookmark, Follow, Notification, MergeRequest, Report] =
        await Promise.all([
            import('@/lib/models/Story').then((m) => m.default),
            import('@/lib/models/Chapter').then((m) => m.default),
            import('@/lib/models/Comment').then((m) => m.default),
            import('@/lib/models/CommentVote').then((m) => m.default),
            import('@/lib/models/Like').then((m) => m.default),
            import('@/lib/models/Bookmark').then((m) => m.default),
            import('@/lib/models/Follow').then((m) => m.default),
            import('@/lib/models/Notification').then((m) => m.default),
            import('@/lib/models/MergeRequest').then((m) => m.default),
            import('@/lib/models/Report').then((m) => m.default),
        ]);

    const stories = await Story.find({ author: { $in: userIds } }).select('_id').lean();
    const storyIds = stories.map((s: any) => s._id);

    const chapters = await Chapter.find({
        $or: [{ author: { $in: userIds } }, { story: { $in: storyIds } }],
    }).select('_id').lean();
    const chapterIds = chapters.map((c: any) => c._id);

    // Comments/Likes/Bookmarks/Reports reference targets by ObjectId; clear by the
    // test user or any story/chapter the run created. Reports may also target the
    // test users themselves (subjectType 'user').
    const contentIds = [...storyIds, ...chapterIds];
    const reportSubjectIds = [...userIds, ...contentIds];

    await Promise.all([
        Chapter.deleteMany({ _id: { $in: chapterIds } }),
        Story.deleteMany({ _id: { $in: storyIds } }),
        Comment.deleteMany({ $or: [{ author: { $in: userIds } }, { targetId: { $in: contentIds } }] }),
        CommentVote.deleteMany({ user: { $in: userIds } }),
        Like.deleteMany({ $or: [{ user: { $in: userIds } }, { target: { $in: contentIds } }] }),
        Bookmark.deleteMany({ $or: [{ user: { $in: userIds } }, { target: { $in: contentIds } }] }),
        Follow.deleteMany({ $or: [{ follower: { $in: userIds } }, { following: { $in: userIds } }] }),
        Notification.deleteMany({ $or: [{ user: { $in: userIds } }, { 'metadata.fromUserId': { $in: userIds } }] }),
        MergeRequest.deleteMany({ $or: [{ submitter: { $in: userIds } }, { story: { $in: storyIds } }] }),
        Report.deleteMany({ $or: [{ reporterUserId: { $in: userIds } }, { subjectId: { $in: reportSubjectIds } }] }),
    ]);

    await User.deleteMany({ _id: { $in: userIds } });

    return { users: userIds.length, stories: storyIds.length, chapters: chapterIds.length };
}
