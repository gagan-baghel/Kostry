import { NextResponse } from 'next/server';

export async function PUT() {
    return NextResponse.json(
        { error: 'Deprecated. Use Clerk account settings.' },
        { status: 410 }
    );
}
