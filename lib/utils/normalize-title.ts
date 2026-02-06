import { normalizeUnicode } from '@/lib/utils/unicode';

export function normalizeTitle(value: string): string {
    return normalizeUnicode(value).trim().toLowerCase();
}
