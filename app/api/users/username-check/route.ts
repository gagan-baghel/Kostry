import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import { getPublicUserVisibilityFilter } from '@/lib/utils/anonymization';
import { rateLimitGuard } from '@/lib/rate-limit';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: NextRequest) {
  // Unauthenticated prefix-regex lookup that reports whether a username exists —
  // i.e. a user enumeration oracle, called per keystroke by the signup form.
  // 60/min keeps type-ahead responsive while bounding bulk enumeration.
  const limited = await rateLimitGuard(
    request,
    { key: 'users:username-check', limit: 60, windowMs: 60_000 },
    'Too many username checks. Please slow down.'
  );
  if (limited) return limited;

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
    ...getPublicUserVisibilityFilter(),
    username: { $regex: regex },
  })
    .select('username _id')
    .limit(5)
    .lean();

  const exact = matches.find(
    (u: any) => u.username.toLowerCase() === username.toLowerCase()
  );

  // Boolean(): without coercion, an anonymous caller (currentUserId undefined)
  // checking a taken name yields `false || undefined` === undefined, leaking a
  // non-boolean `available` to the client.
  const available = !exact || Boolean(currentUserId && exact._id?.toString() === currentUserId);

  const suggestions = matches
    .filter((u: any) => !currentUserId || u._id?.toString() !== currentUserId)
    .map((u: any) => u.username)
    .filter((u: string) => u.toLowerCase() !== username.toLowerCase());

  return NextResponse.json({ available, suggestions });
}
