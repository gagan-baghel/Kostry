// File: app/api/notifications/route.ts
// Purpose: Retrieves and clears user notifications.
// Working: GET returns populated notifications for the authenticated user; DELETE clears all notifications.
// Used by: Notification UI components to display and manage user alerts.

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/middleware/auth';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';

export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        // Re-fetch user to populate notifications
        const userWithNotifications = await User.findById(user._id)
            .populate('notifications.from', 'username displayName avatar')
            .sort({ 'notifications.createdAt': -1 })
            .lean();

        if (!userWithNotifications) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({
            notifications: userWithNotifications.notifications
        });

    } catch (error: any) {
        console.error('Get notifications error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch notifications' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        await connectDB();
        const user = await getAuthUser(request);

        if (!user) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        // Clear all notifications
        await User.findByIdAndUpdate(user._id, { $set: { notifications: [] } });

        return NextResponse.json({ message: 'Notifications cleared' });

    } catch (error: any) {
        console.error('Clear notifications error:', error);
        return NextResponse.json(
            { error: 'Failed to clear notifications' },
            { status: 500 }
        );
    }
}
