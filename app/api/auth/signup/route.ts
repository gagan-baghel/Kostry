import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { hashPassword, generateToken } from '@/lib/auth';

export async function POST(request: NextRequest) {
    try {
        await connectDB();

        const body = await request.json();
        const { username, email, password, displayName, age } = body;

        // Validation
        if (!username || !email || !password || !displayName) {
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

        if (username.length < 3 || username.length > 30) {
            return NextResponse.json(
                { error: 'Username must be between 3 and 30 characters' },
                { status: 400 }
            );
        }

        // Check if user already exists
        const existingUser = await User.findOne({
            $or: [{ email }, { username }],
        });

        if (existingUser) {
            if (existingUser.email === email) {
                return NextResponse.json(
                    { error: 'Email already registered' },
                    { status: 400 }
                );
            }
            if (existingUser.username === username) {
                return NextResponse.json(
                    { error: 'Username already taken' },
                    { status: 400 }
                );
            }
        }

        // Hash password
        const hashedPassword = await hashPassword(password);

        // Validate age if provided
        if (age !== undefined && age !== null) {
            if (age < 13 || age > 120) {
                return NextResponse.json(
                    { error: 'Age must be between 13 and 120' },
                    { status: 400 }
                );
            }
        }

        // Create user
        const user = await User.create({
            username,
            email,
            password: hashedPassword,
            displayName,
            age,
            role: 'writer', // Default role
        });

        // Generate token
        const token = generateToken(user._id.toString());

        return NextResponse.json(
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
                token,
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('Signup error:', error);
        return NextResponse.json(
            { error: 'Failed to create account' },
            { status: 500 }
        );
    }
}
