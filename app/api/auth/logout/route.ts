import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { clearAuthCookie, getSessionCookie, readSessionToken } from '@/lib/auth/session';

export async function POST(request: NextRequest) {
    const response = NextResponse.json({ message: 'Logged out successfully' });
    clearAuthCookie(response);

    // Clearing the cookie only disarms THIS browser. Bumping the generation is
    // what actually revokes the token, so a copy captured before logout (or a
    // session left open on another device) stops working immediately rather
    // than staying valid for the remainder of its 7-day expiry.
    try {
        const session = await readSessionToken(getSessionCookie(request));
        if (session?.sub) {
            await connectDB();
            await User.updateOne({ _id: session.sub }, { $inc: { tokenVersion: 1 } });
        }
    } catch (error) {
        // Never fail the logout itself — the cookie is already cleared on the
        // response above, so this browser is signed out regardless.
        console.error('Failed to bump tokenVersion on logout:', error);
    }

    return response;
}
