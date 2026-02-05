// File: app/api/auth/password/route.ts
// Purpose: Allows authenticated users to change their password.
// Working: Validates current password, hashes new password, updates user record, and rotates auth cookie.
// Used by: User settings page where password change is performed.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import bcrypt from 'bcryptjs';
import { generateToken, getJwtCookieMaxAgeSeconds } from '@/lib/auth';
import { csrfGuard, generateCsrfToken, setCsrfCookie } from '@/lib/csrf';
import { handleApiError } from '@/lib/api/handle-api-error';

export async function PUT(request: NextRequest) {
    try {
        const csrfError = csrfGuard(request);
        if (csrfError) return csrfError;

        const authenticatedUser = await getAuthUser(request);

        if (!authenticatedUser) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        await connectDB();
        const user = await User.findById(authenticatedUser._id).select('+password');

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        const body = await request.json();
        const { currentPassword, newPassword } = body;

        // Validation
        if (!currentPassword || !newPassword) {
            return NextResponse.json(
                { error: 'Current password and new password are required' },
                { status: 400 }
            );
        }

        if (newPassword.length < 8) {
            return NextResponse.json(
                { error: 'New password must be at least 8 characters' },
                { status: 400 }
            );
        }

        // Verify current password
        const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
        if (!isPasswordValid) {
            return NextResponse.json(
                { error: 'Current password is incorrect' },
                { status: 400 }
            );
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        user.password = hashedPassword;
        user.passwordChangedAt = new Date();
        await user.save();

        const newToken = generateToken(user._id.toString());
        const response = NextResponse.json({
            message: 'Password updated successfully'
        });

        response.cookies.set('kostry_token', newToken, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: getJwtCookieMaxAgeSeconds(),
        });
        setCsrfCookie(response, generateCsrfToken());

        return response;
    } catch (error: any) {
        console.error('Update password error:', error);
        return handleApiError(error, 'Failed to update password');
    }
}
