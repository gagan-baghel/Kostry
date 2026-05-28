/**
 * Test-only endpoint for bootstrapping E2E test users.
 * Disabled entirely in production. Requires E2E_TEST_SECRET header.
 */
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { createSessionToken } from '@/lib/auth/session';

function guard(request: NextRequest) {
    if (process.env.NODE_ENV === 'production') {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const secret = process.env.E2E_TEST_SECRET;
    if (!secret) {
        return NextResponse.json({ error: 'E2E_TEST_SECRET not configured' }, { status: 503 });
    }
    if (request.headers.get('x-e2e-secret') !== secret) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return null;
}

export async function POST(request: NextRequest) {
    const denied = guard(request);
    if (denied) return denied;

    await connectDB();
    const body = await request.json();

    if (body.action === 'create-user') {
        const { username, email, displayName, role = 'writer', runId } = body;
        if (!username || !email || !displayName || !runId) {
            return NextResponse.json({ error: 'username, email, displayName, runId are required' }, { status: 400 });
        }
        const allowedRoles = ['writer', 'reader'];
        if (!allowedRoles.includes(role)) {
            return NextResponse.json({ error: `role must be one of: ${allowedRoles.join(', ')}` }, { status: 400 });
        }

        await User.deleteOne({ email });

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

        const sessionToken = await createSessionToken(user._id.toString());
        return NextResponse.json({ userId: user._id.toString(), sessionToken }, { status: 201 });
    }

    if (body.action === 'cleanup') {
        const { runId } = body;
        if (!runId) {
            return NextResponse.json({ error: 'runId is required' }, { status: 400 });
        }
        const safeRunId = runId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = `e2e-${safeRunId}-`;
        await User.deleteMany({ username: { $regex: `^${pattern}` } });
        return NextResponse.json({ cleaned: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
