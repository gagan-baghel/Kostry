import { readJsonObject } from '@/lib/api/read-json';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { rateLimitGuard } from '@/lib/rate-limit';
import { clearAuthCookie, createSessionToken, setAuthCookie } from '@/lib/auth/session';
import { serializeAuthUser, needsProfileCompletion } from '@/lib/auth/user';
import { verifyGoogleCredential, verifyGoogleAuthorizationCode, isGoogleSwipeEnabled, ensureUniqueUsername } from '@/lib/auth/google';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import { handleApiError } from '@/lib/api/handle-api-error';
import { mutationGuard } from '@/lib/api/request-security';

export async function POST(request: NextRequest) {
    const rejected = mutationGuard(request, true);
    if (rejected) return rejected;
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'auth:google', limit: 20, windowMs: 60_000 },
            'Too many login attempts. Please slow down.'
        );
        if (limited) return limited;

        const body = await readJsonObject(request);
        const credential = typeof body?.credential === 'string' ? body.credential.trim() : '';
        const code = typeof body?.code === 'string' ? body.code.trim() : '';
        if ((!credential && !code) || (credential && code) || credential.length > 8192 || code.length > 4096) {
            return NextResponse.json(
                { error: 'Provide exactly one valid Google credential or authorization code' },
                { status: 400 }
            );
        }

        if (code) {
            if (!isGoogleSwipeEnabled()) {
                return NextResponse.json({ error: 'Google swipe login is not configured' }, { status: 503 });
            }
            if (request.headers.get('origin') !== request.nextUrl.origin || request.headers.get('x-requested-with') !== 'XmlHttpRequest') {
                return NextResponse.json({ error: 'Invalid authorization-code request' }, { status: 403 });
            }
        }

        // A credential Google refuses is a CLIENT error, not a server fault.
        // Without this it fell through to handleApiError's catch-all 500, which
        // is both a misleading status and noise in error monitoring: Google ID
        // tokens expire in about an hour, so any user who leaves the login tab
        // open and then clicks sign-in lands here on a perfectly normal path.
        let googleUser;
        try {
            googleUser = code
                ? await verifyGoogleAuthorizationCode(code, request.nextUrl.origin)
                : await verifyGoogleCredential(credential);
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
            // From the display name, never the email: usernames are public URLs.
            const username = await ensureUniqueUsername(googleUser.displayName || 'reader');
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
