import { NextResponse } from 'next/server';

export async function POST() {
    return NextResponse.json(
        { message: 'Signed out via Clerk on the client.' },
        { status: 200 }
    );
}
