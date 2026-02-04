// File: app/api/auth/signup/route.ts
// Purpose: Registers a new user and sets an authentication cookie.
// Working: Validates input, checks for existing user, hashes password, creates user, generates JWT cookie.
// Used by: Signup form component on the frontend.

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { hashPassword, generateToken, getJwtCookieMaxAgeSeconds } from '@/lib/auth';

export async function POST(request: NextRequest) {
    try {
        await connectDB();

        const body = await request.json();
        const { username, email, password, displayName, age } = body;
        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;
        const normalizedUsername = typeof username === 'string' ? username.trim() : username;
        const normalizedDisplayName = typeof displayName === 'string' ? displayName.trim() : displayName;

        // Basic Email Validation regex
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (email && !emailRegex.test(email)) {
            return NextResponse.json(
                { error: 'Invalid email format' },
                { status: 400 }
            );
        }

        // Validation
        if (!normalizedUsername || !normalizedEmail || !password || !normalizedDisplayName) {
            return NextResponse.json(
                { error: 'All fields are required' },
                { status: 400 }
            );
        }

        if (password.length < 8) {
            return NextResponse.json(
                { error: 'Password must be at least 8 characters' },
                { status: 400 }
            );
        }

        if (normalizedUsername.length < 3 || normalizedUsername.length > 30) {
            return NextResponse.json(
                { error: 'Username must be between 3 and 30 characters' },
                { status: 400 }
            );
        }

        // Check if user already exists
        const existingUser = await User.findOne({
            $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
        });

        if (existingUser) {
            if (existingUser.email === normalizedEmail) {
                return NextResponse.json(
                    { error: 'Email already registered' },
                    { status: 400 }
                );
            }
            if (existingUser.username === normalizedUsername) {
                return NextResponse.json(
                    { error: 'Username already taken' },
                    { status: 400 }
                );
            }
        }

        // Hash password
        const hashedPassword = await hashPassword(password);

        // Create user
        const user = await User.create({
            username: normalizedUsername,
            email: normalizedEmail,
            password: hashedPassword,
            displayName: normalizedDisplayName,
            age,
            role: 'writer', // Default role
            passwordChangedAt: new Date(),
        });

        // Generate token
        const token = generateToken(user._id.toString());

        const response = NextResponse.json(
            {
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
            },
            { status: 201 }
        );

        response.cookies.set('kostry_token', token, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: getJwtCookieMaxAgeSeconds(),
        });

        return response;
    } catch (error: any) {
        console.error('Signup error:', error);
        return NextResponse.json(
            { error: 'Failed to create account' },
            { status: 500 }
        );
    }
}
