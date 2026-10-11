import { afterEach, describe, expect, it, vi } from 'vitest';
import Comment from '@/lib/models/Comment';
import Chapter from '@/lib/models/Chapter';
import { EngagementService } from '@/lib/services/EngagementService';

afterEach(() => vi.restoreAllMocks());

function query(value: unknown): any {
    return { select: () => ({ session: () => ({ lean: async () => value }) }) };
}

describe('shared interaction visibility', () => {
    it('rejects pending chapters before considering story publication', async () => {
        vi.spyOn(Chapter, 'findById').mockReturnValue(query({ branchType: 'pending', isArchived: false }));
        expect(await EngagementService.ensureChapterExists('chapter', 'viewer')).toBeNull();
    });
    it('resolves nested comment targets to the underlying visibility rule', async () => {
        vi.spyOn(Comment, 'findById')
            .mockReturnValueOnce(query({ targetType: 'comment', targetId: 'parent' }))
            .mockReturnValueOnce(query({ targetType: 'story', targetId: 'hidden-story' }));
        const visibility = vi.spyOn(EngagementService, 'ensureStoryExists').mockResolvedValue(null);
        expect(await EngagementService.ensureCommentThreadVisible('reply', 'viewer')).toBe(false);
        expect(visibility).toHaveBeenCalledWith('hidden-story', 'viewer', undefined);
    });
    it('fails closed on a comment cycle', async () => {
        const lookup = vi.spyOn(Comment, 'findById').mockReturnValue(query({ targetType: 'comment', targetId: 'cycle' }));
        expect(await EngagementService.ensureCommentThreadVisible('cycle', 'viewer')).toBe(false);
        expect(lookup).toHaveBeenCalledTimes(1);
    });
});
