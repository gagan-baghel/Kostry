import connectDB from '@/lib/mongodb';
import ReadDedupe from '@/lib/models/ReadDedupe';

const DEFAULT_TTL_MS = 60_000;

export async function shouldTrackRead(key: string, ttlMs: number = DEFAULT_TTL_MS): Promise<boolean> {
    if (process.env.READ_DEDUPE_STORE === 'memory') {
        return shouldTrackReadMemory(key, ttlMs);
    }

    await connectDB();

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs);

    const existing = await ReadDedupe.findOne({ key }).lean();

    if (!existing || existing.expiresAt <= now) {
        await ReadDedupe.updateOne(
            { key },
            { $set: { expiresAt } },
            { upsert: true }
        );
        return true;
    }

    return false;
}

type ReadDedupeStore = Map<string, number>;

function getStore(): ReadDedupeStore {
    const globalAny = globalThis as typeof globalThis & { __readDedupeStore?: ReadDedupeStore };
    if (!globalAny.__readDedupeStore) {
        globalAny.__readDedupeStore = new Map();
    }
    return globalAny.__readDedupeStore;
}

function shouldTrackReadMemory(key: string, ttlMs: number): boolean {
    const store = getStore();
    const now = Date.now();
    const last = store.get(key);

    if (last && now - last < ttlMs) {
        return false;
    }

    store.set(key, now);
    return true;
}
