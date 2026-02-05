export function normalizeUnicode(value: string): string {
    return value.normalize('NFC');
}
