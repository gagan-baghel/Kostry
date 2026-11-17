import { beforeEach, describe, expect, it, vi } from 'vitest';
const revalidate = vi.hoisted(() => vi.fn());
vi.mock('next/cache', () => ({ revalidateTag: revalidate }));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/lib/seo/indexnow', () => ({ pingIndexNow: vi.fn() }));
import { revalidateChapter, revalidatePublicIdentity, revalidateSuggestions } from '@/lib/cache-tags';

beforeEach(() => revalidate.mockClear());

describe('privacy-sensitive cache invalidation', () => {
    it('expires both ID and slug chapter/universe entries immediately', () => {
        revalidateChapter({ storyId: 'id', storySlug: 'slug', chapterSlug: 'chapter' });
        for (const tag of [
            'chapter:id:chapter',
            'chapter:slug:chapter',
            'universe:id',
            'universe:slug',
            'story:id',
            'story:slug',
            'catalog',
        ]) {
            expect(revalidate).toHaveBeenCalledWith(tag, { expire: 0 });
        }
    });
    it('expires author identities and recommendation/catalog results', () => {
        revalidatePublicIdentity();
        expect(revalidate).toHaveBeenCalledWith('public-identities', { expire: 0 });
        expect(revalidate).toHaveBeenCalledWith('catalog', { expire: 0 });
    });
    it('invalidates only the changed viewer suggestion key', () => {
        revalidateSuggestions('viewer');
        expect(revalidate).toHaveBeenCalledWith('suggestions:viewer', { expire: 0 });
    });
});
