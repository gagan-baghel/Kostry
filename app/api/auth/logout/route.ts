import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { clearAuthCookie, getSessionCookie, readSessionToken } from '@/lib/auth/session';
import { mutationGuard } from '@/lib/api/request-security';

export async function POST(request: NextRequest) {
    const rejected = mutationGuard(request);
    if (rejected) return rejected;
    const response = NextResponse.json({ message: 'Logged out successfully' });

    // Clearing the cookie only disarms THIS browser. Bumping the generation is
    // what actually revokes the token, so a copy captured before logout (or a
    // session left open on another device) stops working immediately rather
    // than staying valid for the remainder of its 7-day expiry.
    try {
        const session = await readSessionToken(getSessionCookie(request));
        if (session?.sub) {
            await connectDB();
            const version = session.v ?? 0;
            await User.updateOne({
                _id: session.sub,
                ...(version === 0
                    ? { $or: [{ tokenVersion: 0 }, { tokenVersion: { $exists: false } }] }
                    : { tokenVersion: version }),
            }, { $inc: { tokenVersion: 1 } });
        }
    } catch (error) {
        console.error('Failed to bump tokenVersion on logout:', error);
        return NextResponse.json({ error: 'Unable to revoke your session. Please retry.' }, { status: 503 });
    }

    clearAuthCookie(response);
    return response;
}
