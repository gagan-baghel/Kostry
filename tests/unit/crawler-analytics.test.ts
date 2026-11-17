import { describe, expect, it } from 'vitest';
import { identifyCrawler, normalizePath } from '@/lib/seo/crawler-analytics';

describe('identifyCrawler', () => {
    it('ignores ordinary browser traffic', () => {
        expect(
            identifyCrawler(
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
            ),
        ).toBeNull();
        expect(identifyCrawler(null)).toBeNull();
        expect(identifyCrawler('')).toBeNull();
    });

    /**
     * Ordering is load-bearing: three different Anthropic agents contain the
     * substring "Claude", and two of them are retrieval agents that cite and
     * link while ClaudeBot is a training crawler. Matching ClaudeBot first
     * would silently misclassify every referral-sending visit as training
     * traffic — exactly the distinction this whole split exists to preserve.
     */
    it('distinguishes Anthropic retrieval agents from the training crawler', () => {
        expect(identifyCrawler('Mozilla/5.0 (compatible; Claude-User/1.0; +Anthropic-ai)')).toEqual({
            name: 'Claude-User',
            kind: 'retrieval',
        });
        expect(identifyCrawler('Mozilla/5.0 (compatible; Claude-SearchBot/1.0)')).toEqual({
            name: 'Claude-SearchBot',
            kind: 'retrieval',
        });
        expect(identifyCrawler('Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)')).toEqual({
            name: 'ClaudeBot',
            kind: 'training',
        });
    });

    it('distinguishes OpenAI retrieval agents from GPTBot', () => {
        expect(identifyCrawler('Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)')).toEqual({
            name: 'OAI-SearchBot',
            kind: 'retrieval',
        });
        expect(identifyCrawler('Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)')).toEqual({
            name: 'GPTBot',
            kind: 'training',
        });
    });

    it('classifies Bingbot as search, since it also feeds Copilot', () => {
        expect(identifyCrawler('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)')).toEqual({
            name: 'Bingbot',
            kind: 'search',
        });
    });

    it('recognises the other major retrieval agents', () => {
        expect(identifyCrawler('Mozilla/5.0 (compatible; PerplexityBot/1.0)')?.kind).toBe('retrieval');
        expect(identifyCrawler('Google-Extended')?.kind).toBe('retrieval');
    });
});

describe('normalizePath', () => {
    /**
     * Without collapsing to route patterns the per-crawler path hash grows one
     * field per crawled URL, so the counters become an unbounded log as the
     * corpus grows.
     */
    it('collapses content URLs to bounded route shapes', () => {
        expect(normalizePath('/stories/the-lighthouse-at-vela')).toBe('/stories/:slug');
        expect(normalizePath('/stories/the-lighthouse-at-vela/chapters/second-light')).toBe(
            '/stories/:slug/chapters/:chapterSlug',
        );
        expect(normalizePath('/stories/the-lighthouse-at-vela/universe')).toBe('/stories/:slug/universe');
        expect(normalizePath('/profile/seedwriter')).toBe('/profile/:username');
        expect(normalizePath('/genres/mystery')).toBe('/genres/:genre');
        expect(normalizePath('/sitemaps/chapters-0.xml')).toBe('/sitemaps/:shard');
    });

    it('keeps fixed routes intact so they stay individually countable', () => {
        expect(normalizePath('/')).toBe('/');
        expect(normalizePath('/about')).toBe('/about');
        expect(normalizePath('/llms.txt')).toBe('/llms.txt');
        expect(normalizePath('/genres')).toBe('/genres');
    });

    it('bounds API paths to their first segment', () => {
        expect(normalizePath('/api/stories/abc123/chapters')).toBe('/api/stories');
    });
});
