import { beforeEach, describe, expect, it, vi } from 'vitest';

// ensureUniqueUsername probes the User model; stub it so the test needs no DB.
const exists = vi.fn();
vi.mock('@/lib/models/User', () => ({
    default: {
        exists: (...args: unknown[]) => exists(...args),
    },
}));

// Static import is fine: vi.mock is hoisted above it, so the stub is already in
// place when the module is evaluated.
import { ensureUniqueUsername } from '@/lib/auth/google';

beforeEach(() => {
    exists.mockReset();
});

describe('ensureUniqueUsername', () => {
    it('returns the base name when it is free', async () => {
        exists.mockResolvedValue(null);
        // Callers pass a display name ("John Doe") or a typed username; dots
        // and spaces both become underscores in the slugifier.
        expect(await ensureUniqueUsername('john.doe')).toBe('john_doe');
    });

    it('appends the first free numeric suffix', async () => {
        // base taken, base+"1" taken, base+"2" free
        exists.mockResolvedValueOnce({ _id: 'x' })
            .mockResolvedValueOnce({ _id: 'x' })
            .mockResolvedValue(null);

        expect(await ensureUniqueUsername('john')).toBe('john2');
    });

    it('stops probing after the bound instead of scanning forever', async () => {
        // Every candidate is taken — the old unbounded `while` loop would never
        // return here, issuing one DB round-trip per iteration indefinitely.
        exists.mockResolvedValue({ _id: 'x' });

        const result = await ensureUniqueUsername('john');

        expect(exists).toHaveBeenCalledTimes(10);
        // Falls back to a random suffix rather than the next number in sequence.
        expect(result).not.toBe('john10');
        expect(result.startsWith('john')).toBe(true);
    });

    it('treats a differently-cased existing name as taken', async () => {
        exists.mockResolvedValue(null);
        await ensureUniqueUsername('alice');
        const filter = exists.mock.calls[0][0] as { username: { $regex: RegExp } };
        expect(filter.username.$regex.test('ALICE')).toBe(true);
        expect(filter.username.$regex.test('alice1')).toBe(false);
    });

    it('never exceeds the 30-char username limit', async () => {
        exists.mockResolvedValue({ _id: 'x' });
        const result = await ensureUniqueUsername('a'.repeat(60));
        expect(result.length).toBeLessThanOrEqual(30);
    });
});
