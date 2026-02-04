import { NextRequest, NextResponse } from 'next/server';
import { generateCsrfToken, setCsrfCookie } from '@/lib/csrf';

export async function GET(request: NextRequest) {
    const existing = request.cookies.get('kostry_csrf')?.value;
    const token = existing || generateCsrfToken();

    const response = NextResponse.json({ csrfToken: token });
    if (!existing) {
        setCsrfCookie(response, token);
    }

    return response;
}
