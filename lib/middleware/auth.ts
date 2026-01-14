import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractToken } from '@/lib/auth';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';

export interface AuthenticatedRequest extends NextRequest {
    userId?: string;
    user?: any;
}

/**
 * Middleware to authenticate API requests
 * Extracts and verifies JWT token from Authorization header
 */
export async function authenticate(request: NextRequest) {
    try {
        const authHeader = request.headers.get('authorization');
        const token = extractToken(authHeader);

        if (!token) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        const decoded = verifyToken(token);

        if (!decoded) {
            return NextResponse.json(
                { error: 'Invalid or expired token' },
                { status: 401 }
            );
        }

        // Connect to database and fetch user
        await connectDB();
        const user = await User.findById(decoded.userId).select('-password');

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 401 }
            );
        }

        // Attach user to request (we'll use this pattern in route handlers)
        return { userId: decoded.userId, user };
    } catch (error) {
        return NextResponse.json(
            { error: 'Authentication failed' },
            { status: 401 }
        );
    }
}

/**
 * Helper to get authenticated user from request
 */
export async function getAuthUser(request: NextRequest) {
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
        return null;
    }

    const decoded = verifyToken(token);
    if (!decoded) {
        return null;
    }

    await connectDB();
    const user = await User.findById(decoded.userId).select('-password');
    return user;
}
