import { Types } from 'mongoose';
import User from '@/lib/models/User';
import { escapeRegExp } from '@/lib/api/validation';
import { getPublicUserVisibilityFilter } from '@/lib/utils/anonymization';

export function buildCaseInsensitiveUsernameRegex(username: string) {
    const normalized = username.trim();
    return new RegExp(`^${escapeRegExp(normalized)}$`, 'i');
}

export async function findUserByUsername(username: string, select?: string, options?: { visibleOnly?: boolean }) {
    const normalized = username.trim();
    if (!normalized) return null;

    const query: Record<string, unknown> = {
        username: { $regex: buildCaseInsensitiveUsernameRegex(normalized) },
    };

    if (options?.visibleOnly) {
        Object.assign(query, getPublicUserVisibilityFilter());
    }

    const cursor = User.findOne(query);
    return (select ? cursor.select(select) : cursor).lean();
}

export async function findUserByUsernameOrId(value: string, select?: string, options?: { visibleOnly?: boolean }) {
    const normalized = value.trim();
    if (!normalized) return null;

    const or: Record<string, unknown>[] = [{ username: { $regex: buildCaseInsensitiveUsernameRegex(normalized) } }];
    if (Types.ObjectId.isValid(normalized)) {
        or.push({ _id: new Types.ObjectId(normalized) });
    }
    const query: Record<string, unknown> = { $or: or };

    if (options?.visibleOnly) {
        Object.assign(query, getPublicUserVisibilityFilter());
    }

    const cursor = User.findOne(query);
    return (select ? cursor.select(select) : cursor).lean();
}
