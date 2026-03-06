import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import { SYSTEM_ANONYMOUS_CLERK_ID } from '@/lib/utils/anonymization';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('username') || '';
  const username = raw.trim();

  if (!username || username.length < 3) {
    return NextResponse.json({ available: false, suggestions: [] }, { status: 400 });
  }

  await connectDB();
  const currentUser = await getAuthUser(request);
  const currentUserId = currentUser?._id?.toString();

  const escaped = escapeRegex(username);
  const regex = new RegExp(`^${escaped}`, 'i');

  const matches = await User.find({
    username: { $regex: regex },
    clerkUserId: { $ne: SYSTEM_ANONYMOUS_CLERK_ID },
    'moderation.status': { $nin: ['disabled', 'banned'] },
    'moderation.loginBlocked': { $ne: true },
  })
    .select('username _id')
    .limit(5)
    .lean();

  const exact = matches.find(
    (u: any) => u.username.toLowerCase() === username.toLowerCase()
  );

  const available = !exact || (currentUserId && exact._id?.toString() === currentUserId);

  const suggestions = matches
    .filter((u: any) => !currentUserId || u._id?.toString() !== currentUserId)
    .map((u: any) => u.username)
    .filter((u: string) => u.toLowerCase() !== username.toLowerCase());

  return NextResponse.json({ available, suggestions });
}
