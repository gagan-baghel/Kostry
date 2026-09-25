import type { Metadata } from 'next';
import ProfileClient from './ProfileClient';
import { getPublicProfileForMetadata } from '@/lib/services/UserQueryService';
import { DEFAULT_OG_IMAGE, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { profileGraph } from '@/lib/seo/schema';

// Cached (ISR): only the metadata and schema are rendered here, and they change
// rarely; the profile body loads in the browser. Force-dynamic made every
// profile click wait on a server render and blocked prefetching.
export const revalidate = 300;

export async function generateStaticParams() {
    return [];
}

type ProfilePageProps = {
    params: Promise<{ username: string }>;
};

/**
 * Server shell so the profile can carry its own metadata — the page body is a
 * Client Component and cannot export generateMetadata itself. Without this,
 * every profile shared to a social card rendered the generic site-wide title,
 * description and OG image.
 */
export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
    const { username } = await params;
    const profile = await getPublicProfileForMetadata(username);

    if (!profile) {
        // Hidden, banned, internal, or nonexistent: give crawlers nothing to
        // index rather than a title that confirms the handle exists.
        return {
            title: 'Profile not found — Kostry',
            robots: { index: false, follow: false },
        };
    }

    const name = profile.displayName || profile.username;
    const title = `${name} (@${profile.username}) — Kostry`;
    const description =
        profile.bio?.trim() ||
        `${name} writes collaborative stories on Kostry. Read their work and the branches they've contributed.`;
    const canonical = withSiteUrl(`/profile/${profile.username}`);

    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            type: 'profile',
            siteName: 'Kostry',
            // The site card first: sign-in avatars are ~96px, too small for
            // LinkedIn's preview, which takes the first image it finds.
            images: profile.avatar ? [DEFAULT_OG_IMAGE, { url: profile.avatar }] : [DEFAULT_OG_IMAGE],
        },
        twitter: {
            card: profile.avatar ? 'summary' : 'summary_large_image',
            title,
            description,
            images: profile.avatar ? [profile.avatar] : undefined,
        },
    };
}

/**
 * The profile body is a Client Component, so the entity graph is emitted from
 * this server shell.
 *
 * Authors were previously unresolvable across the corpus: bare `Person` objects
 * with a display name and nothing else, so the same writer across twelve
 * chapters was twelve unrelated strings that could never accumulate authority.
 * A `@id`-bearing `Person` here is what those chapter-level author references
 * resolve to.
 */
export default async function ProfilePage({ params }: ProfilePageProps) {
    const { username } = await params;
    const profile = await getPublicProfileForMetadata(username).catch(() => null);

    return (
        <>
            {profile && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLd(profileGraph(profile as any)) }}
                />
            )}
            <ProfileClient />
        </>
    );
}
