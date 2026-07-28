import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { checkRateLimit } from '@/lib/rate-limit';
import { clearAuthCookie, createSessionToken, setAuthCookie } from '@/lib/auth/session';
import { serializeAuthUser, needsProfileCompletion } from '@/lib/auth/user';
import { verifyGoogleCredential, ensureUniqueUsername } from '@/lib/auth/google';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import { handleApiError } from '@/lib/api/handle-api-error';

export async function POST(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'auth:google',
            limit: 20,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many login attempts. Please slow down.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        const body = await request.json();
        const credential = typeof body?.credential === 'string' ? body.credential.trim() : '';
        if (!credential) {
            return NextResponse.json(
                { error: 'Google credential is required' },
                { status: 400 }
            );
        }

        // A credential Google refuses is a CLIENT error, not a server fault.
        // Without this it fell through to handleApiError's catch-all 500, which
        // is both a misleading status and noise in error monitoring: Google ID
        // tokens expire in about an hour, so any user who leaves the login tab
        // open and then clicks sign-in lands here on a perfectly normal path.
        let googleUser;
        try {
            googleUser = await verifyGoogleCredential(credential);
        } catch (error) {
            console.warn('Google credential rejected:', error instanceof Error ? error.message : error);
            return NextResponse.json(
                { error: 'Google sign-in failed or expired. Please try again.' },
                { status: 401 }
            );
        }

        if (!googleUser.emailVerified) {
            return NextResponse.json(
                { error: 'Google account email is not verified' },
                { status: 403 }
            );
        }

        await connectDB();

        let wasCreated = false;
        let user = await User.findOne({
            $or: [
                { googleId: googleUser.googleId },
                { email: googleUser.email },
            ],
        });

        if (!user) {
            const username = await ensureUniqueUsername(
                googleUser.email.split('@')[0] || googleUser.displayName || 'user'
            );
            user = await User.create({
                username,
                email: googleUser.email,
                googleId: googleUser.googleId,
                displayName: googleUser.displayName,
                avatar: googleUser.avatar,
                role: 'writer',
                achievements: [],
                onboardingCompletedAt: null,
            });
            wasCreated = true;
        } else {
            let shouldSave = false;

            if (user.googleId && user.googleId !== googleUser.googleId) {
                return NextResponse.json(
                    { error: 'This email is already linked to a different Google account.' },
                    { status: 409 }
                );
            }
            if (!user.googleId) {
                user.googleId = googleUser.googleId;
                shouldSave = true;
            }
            if (!user.avatar && googleUser.avatar) {
                user.avatar = googleUser.avatar;
                shouldSave = true;
            }
            if (!user.displayName && googleUser.displayName) {
                user.displayName = googleUser.displayName;
                shouldSave = true;
            }

            if (shouldSave) {
                await user.save();
            }
        }

        if (isUserAccessBlocked(user)) {
            const response = NextResponse.json(
                { error: 'Account is unavailable' },
                { status: 403 }
            );
            clearAuthCookie(response);
            return response;
        }

        const token = await createSessionToken(user._id.toString(), user.tokenVersion ?? 0);
        const response = NextResponse.json({
            user: serializeAuthUser(user),
            wasCreated,
            needsOnboarding: needsProfileCompletion(user),
        });
        setAuthCookie(response, token);
        return response;
    } catch (error: any) {
        console.error('Google auth error:', error);
        return handleApiError(error, 'Failed to authenticate with Google');
    }
}
