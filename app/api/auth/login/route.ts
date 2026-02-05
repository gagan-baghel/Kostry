// File: app/api/auth/login/route.ts
// Purpose: Handles user login and sets authentication cookie.
// Working: Validates credentials, checks password, generates JWT cookie.
// Used by: Login form component on the frontend.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { comparePassword, generateToken, getJwtCookieMaxAgeSeconds } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { generateCsrfToken, setCsrfCookie } from '@/lib/csrf';
import { handleApiError } from '@/lib/api/handle-api-error';

export async function POST(request: NextRequest) {
    try {
        const rate = await checkRateLimit(request, {
            key: 'auth:login',
            limit: 10,
            windowMs: 60_000,
        });
        if (!rate.allowed) {
            const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
            return NextResponse.json(
                { error: 'Too many login attempts. Please try again later.' },
                { status: 429, headers: { 'Retry-After': String(retryAfter) } }
            );
        }

        await connectDB();

        const body = await request.json();
        const { email, password } = body;
        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;

        // Basic Email Validation regex
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (normalizedEmail && !emailRegex.test(normalizedEmail)) {
            return NextResponse.json(
                { error: 'Invalid email format' },
                { status: 400 }
            );
        }

        // Validation
        if (!normalizedEmail || !password) {
            return NextResponse.json(
                { error: 'Email and password are required' },
                { status: 400 }
            );
        }

        // Find user
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            return NextResponse.json(
                { error: 'Invalid email or password' },
                { status: 401 }
            );
        }

        // Verify password
        const isPasswordValid = await comparePassword(password, user.password);

        if (!isPasswordValid) {
            return NextResponse.json(
                { error: 'Invalid email or password' },
                { status: 401 }
            );
        }

        // Generate token
        const token = generateToken(user._id.toString());

        const response = NextResponse.json({
            user: {
                _id: user._id,
                id: user._id.toString(),
                username: user.username,
                email: user.email,
                displayName: user.displayName,
                role: user.role,
                avatar: user.avatar,
                bio: user.bio,
                achievements: user.achievements || [],
            },
        });

        response.cookies.set('kostry_token', token, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: getJwtCookieMaxAgeSeconds(),
        });
        setCsrfCookie(response, generateCsrfToken());

        return response;
    } catch (error) {
        console.error('Login error:', error);
        return handleApiError(error, 'Login failed');
    }
}
