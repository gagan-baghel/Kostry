import { NextRequest } from 'next/server';
import { HttpError } from '@/lib/api/transaction';

export async function readJsonObject(request: NextRequest): Promise<Record<string, unknown>> {
    const value: unknown = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new HttpError(400, 'JSON body must be an object');
    }
    return value as Record<string, unknown>;
}
