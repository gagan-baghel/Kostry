export function parseDobInput(input: unknown): Date | null {
    if (typeof input === 'string') {
        const trimmed = input.trim();
        if (!trimmed) return null;
        const match = /^\d{4}-\d{2}-\d{2}$/.exec(trimmed);
        if (!match) return null;
        const [yearStr, monthStr, dayStr] = trimmed.split('-');
        const year = Number(yearStr);
        const month = Number(monthStr);
        const day = Number(dayStr);
        if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
            return null;
        }
        if (month < 1 || month > 12 || day < 1 || day > 31) return null;
        const date = new Date(year, month - 1, day);
        if (
            date.getFullYear() !== year ||
            date.getMonth() !== month - 1 ||
            date.getDate() !== day
        ) {
            return null;
        }
        return date;
    }

    if (input instanceof Date && !Number.isNaN(input.getTime())) {
        return new Date(input.getFullYear(), input.getMonth(), input.getDate());
    }

    return null;
}

export function calculateAgeFromDob(input: Date | string | null | undefined): number | null {
    const dob = parseDobInput(input instanceof Date ? input : input ?? null);
    if (!dob) return null;

    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
        age -= 1;
    }
    return age;
}

export function formatDobForInput(input: Date | string | null | undefined): string {
    const dob = parseDobInput(input instanceof Date ? input : input ?? null);
    if (!dob) return '';
    const year = dob.getFullYear();
    const month = String(dob.getMonth() + 1).padStart(2, '0');
    const day = String(dob.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
