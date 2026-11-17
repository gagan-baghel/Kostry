// File: app/api/auth/google/route.ts
// Purpose: POST signs in with a Google ID token (`credential`) or, for the swipe control, an authorization `code`; creates the account on first sign-in.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { rateLimitGuard } from '@/lib/rate-limit';
import { clearAuthCookie, createSessionToken, setAuthCookie } from '@/lib/auth/session';
import { serializeAuthUser, needsProfileCompletion } from '@/lib/auth/user';
import { isGoogleSwipeEnabled, verifyGoogleAuthorizationCode, verifyGoogleCredential } from '@/lib/auth/google';
import { findOrCreateGoogleUser } from '@/lib/services/AccountService';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';
import { handleApiError } from '@/lib/api/handle-api-error';
import { readJsonObject } from '@/lib/api/read-json';
import { HttpError } from '@/lib/api/transaction';
import { mutationGuard } from '@/lib/api/request-security';
import { log } from '@/lib/log';

const MAX_CREDENTIAL_LENGTH = 8192;
const MAX_CODE_LENGTH = 4096;

export async function POST(request: NextRequest) {
    const rejected = mutationGuard(request, true);
    if (rejected) return rejected;
    try {
        const limited = await rateLimitGuard(
            request,
            { key: 'auth:google', limit: 20, windowMs: 60_000 },
            'Too many login attempts. Please slow down.',
        );
        if (limited) return limited;

        const body = await readJsonObject(request);
        const credential = typeof body.credential === 'string' ? body.credential.trim() : '';
        const code = typeof body.code === 'string' ? body.code.trim() : '';
        if (
            (!credential && !code) ||
            (credential && code) ||
            credential.length > MAX_CREDENTIAL_LENGTH ||
            code.length > MAX_CODE_LENGTH
        ) {
            throw new HttpError(400, 'Provide exactly one valid Google credential or authorization code');
        }

        if (code) {
            if (!isGoogleSwipeEnabled()) throw new HttpError(503, 'Google swipe login is not configured');
            if (
                request.headers.get('origin') !== request.nextUrl.origin ||
                request.headers.get('x-requested-with') !== 'XmlHttpRequest'
            ) {
                throw new HttpError(403, 'Invalid authorization-code request');
            }
        }

        // A credential Google refuses is a client error, not a server fault:
        // ID tokens expire in about an hour, so a login tab left open lands here
        // on a perfectly normal path.
        let googleUser;
        try {
            googleUser = code
                ? await verifyGoogleAuthorizationCode(code, request.nextUrl.origin)
                : await verifyGoogleCredential(credential);
        } catch (error) {
            log.warn('auth.google_credential_rejected', {
                reason: error instanceof Error ? error.message : String(error),
            });
            throw new HttpError(401, 'Google sign-in failed or expired. Please try again.');
        }
        if (!googleUser.emailVerified) throw new HttpError(403, 'Google account email is not verified');

        await connectDB();
        const { user, wasCreated } = await findOrCreateGoogleUser(googleUser);

        if (isUserAccessBlocked(user)) {
            const response = NextResponse.json({ error: 'Account is unavailable' }, { status: 403 });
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
    } catch (error) {
        return handleApiError(error, 'Failed to authenticate with Google');
    }
}
