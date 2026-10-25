import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/lib/models/User';
import { getAuthUser } from '@/lib/middleware/auth';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';
import { ensureUniqueUsername } from '@/lib/auth/google';
import { rateLimitGuard } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
  // Unauthenticated and reports whether a username exists — an enumeration
  // oracle, called per keystroke by the settings form. 60/min bounds it.
  const limited = await rateLimitGuard(
    request,
    { key: 'users:username-check', limit: 60, windowMs: 60_000 },
    'Too many username checks. Please slow down.'
  );
  if (limited) return limited;

  const username = (request.nextUrl.searchParams.get('username') || '').trim();
  if (username.length < 3) {
    return NextResponse.json({ available: false, suggestions: [] }, { status: 400 });
  }

  await connectDB();
  const currentUser = await getAuthUser(request);

  // Same rule PUT /api/auth/me enforces: any account, case-insensitive.
  const owner = await User.findOne({ username: { $regex: buildCaseInsensitiveUsernameRegex(username) } })
    .select('_id')
    .lean();
  const available = !owner || String(owner._id) === String(currentUser?._id);
  if (available) {
    return NextResponse.json({ available, suggestions: [] });
  }

  // One name that is actually free, not other members' taken names.
  const free = await ensureUniqueUsername(username);
  const suggestions = free.toLowerCase() === username.toLowerCase() ? [] : [free];
  return NextResponse.json({ available, suggestions });
}
