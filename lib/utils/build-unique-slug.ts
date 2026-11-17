import mongoose from 'mongoose';
import Chapter from '@/lib/models/Chapter';

export async function buildUniqueSlug(params: {
    storyId: string;
    baseSlug: string;
    session?: mongoose.ClientSession;
}): Promise<string> {
    let slug = params.baseSlug;
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const exists = await Chapter.findOne(
            { story: params.storyId, slug },
            undefined,
            params.session ? { session: params.session } : undefined,
        ).lean();
        if (!exists) {
            return slug;
        }
        slug = `${params.baseSlug}-${attempt + 1}`;
    }
    return `${params.baseSlug}-${Date.now()}`;
}
