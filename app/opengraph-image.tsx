import { ImageResponse } from 'next/og';

/**
 * Site-wide social card: the og:image for every page that has no card of its
 * own (home, explore, genres, about, profiles…). Stories override it with
 * their own card in app/stories/[slug]/opengraph-image.tsx.
 *
 * Without it the home page shipped no og:image at all, and LinkedIn refuses to
 * render a preview for a link without one. Same visual language as the story
 * card so shared links look like one product. No data, so Next renders it once
 * at build time.
 */
export const alt = 'Kostry — collaborative branching stories';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const AMBER = '#f59e0b';

export default function SiteOpengraphImage() {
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
                    <div style={{ width: 40, height: 40, borderRadius: 999, background: AMBER, display: 'flex' }} />
                    <div style={{ fontSize: 28, color: '#ffffff', letterSpacing: 6, fontWeight: 700 }}>KOSTRY</div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                    <div style={{ fontSize: 76, lineHeight: 1.08, color: '#ffffff', fontWeight: 700, display: 'flex' }}>
                        Where stories branch into infinite universes
                    </div>
                    <div style={{ fontSize: 32, color: '#a3a3a3', display: 'flex' }}>
                        Every reader becomes a co-author. Read, branch and write stories together.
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
                    <div style={{ display: 'flex' }}>Read</div>
                    <div style={{ display: 'flex', color: AMBER }}>Branch</div>
                    <div style={{ display: 'flex' }}>Write together</div>
                    <div style={{ display: 'flex', marginLeft: 'auto', color: '#737373' }}>kostry.in</div>
                </div>
            </div>
        ),
        size
    );
}
