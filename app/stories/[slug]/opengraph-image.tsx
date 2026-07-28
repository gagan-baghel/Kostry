import { ImageResponse } from 'next/og';
import { getPublicStory } from '@/lib/services/StoryQueryService';

/**
 * Per-story social card, rendered on demand.
 *
 * Next picks this file up by convention and emits the og:image / twitter:image
 * tags itself — no manual metadata wiring. Replaces the generic site-wide image
 * that every shared story link previously showed, which is the single highest
 * leverage change for link click-through.
 *
 * `next/og` ships with Next, so this adds no dependency.
 */
export const alt = 'Story on Kostry';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// The card is cheap to render but hits Mongo, so let the CDN hold it.
export const revalidate = 3600;

const AMBER = '#f59e0b';

export default async function StoryOpengraphImage({
    params,
}: {
    // Promise, like every other route param in the App Router — awaiting it is
    // load-bearing. Declaring it as a plain object still typechecks and silently
    // yields `undefined`, which renders the generic fallback card instead.
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const story = await getPublicStory(slug).catch(() => null);

    const title = story?.title || 'Kostry';
    const author = story?.author?.displayName || story?.author?.username || 'Anonymous';
    const chapters = story?.stats?.totalChapters ?? 0;
    const branches = story?.stats?.totalBranches ?? 0;
    const genre = story?.genre;

    // Reading time from episode count — the story document has no word count,
    // and pulling every chapter body just to render a card is not worth it.
    // ~4 min per episode is a deliberately rough, honest estimate.
    const readingMinutes = Math.max(1, chapters * 4);

    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    background: '#0a0a0a',
                    padding: '64px 72px',
                    fontFamily: 'sans-serif',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 999,
                            background: AMBER,
                            display: 'flex',
                        }}
                    />
                    <div
                        style={{
                            fontSize: 28,
                            color: '#ffffff',
                            letterSpacing: 6,
                            fontWeight: 700,
                        }}
                    >
                        KOSTRY
                    </div>
                    {genre ? (
                        <div
                            style={{
                                marginLeft: 'auto',
                                fontSize: 22,
                                color: AMBER,
                                border: `2px solid ${AMBER}`,
                                borderRadius: 999,
                                padding: '6px 22px',
                                textTransform: 'uppercase',
                                letterSpacing: 2,
                            }}
                        >
                            {genre}
                        </div>
                    ) : null}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    <div
                        style={{
                            fontSize: title.length > 48 ? 62 : 78,
                            lineHeight: 1.08,
                            color: '#ffffff',
                            fontWeight: 700,
                            // ImageResponse has no line-clamp; cap in JS instead.
                            display: 'flex',
                        }}
                    >
                        {title.length > 96 ? `${title.slice(0, 96)}…` : title}
                    </div>
                    <div style={{ fontSize: 30, color: '#a3a3a3', display: 'flex' }}>
                        by {author}
                    </div>
                </div>

                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 40,
                        fontSize: 26,
                        color: '#d4d4d4',
                        borderTop: '2px solid #262626',
                        paddingTop: 28,
                    }}
                >
                    <div style={{ display: 'flex' }}>
                        {chapters} episode{chapters === 1 ? '' : 's'}
                    </div>
                    <div style={{ display: 'flex' }}>
                        {branches} branch{branches === 1 ? '' : 'es'}
                    </div>
                    <div style={{ display: 'flex' }}>~{readingMinutes} min read</div>
                </div>
            </div>
        ),
        size
    );
}
