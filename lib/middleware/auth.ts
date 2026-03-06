import { NextRequest } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import User from '@/lib/models/User';
import connectDB from '@/lib/mongodb';
import { isUserAccessBlocked } from '@/lib/utils/anonymization';

export interface AuthenticatedRequest extends NextRequest {
    userId?: string;
    user?: any;
}


/**
 * Helper to get authenticated user from request
 * SECURITY: We intentionally fetch current moderation state from DB every time.
 * This guarantees disabled/banned users are blocked immediately.
 */
export async function getAuthUser(_request: NextRequest) {
    const { isAuthenticated, userId } = await auth();
    if (!isAuthenticated || !userId) {
        return null;
    }

    await connectDB();
    const user = await User.findOne({ clerkUserId: userId }).select('-password').lean();
    if (isUserAccessBlocked(user)) {
        return null;
    }
    return user;
}
