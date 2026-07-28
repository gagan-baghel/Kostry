import type { Metadata } from 'next';
import ProfileClient from './ProfileClient';
import { getPublicProfileForMetadata } from '@/lib/services/UserQueryService';
import { withSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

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
            images: profile.avatar ? [{ url: profile.avatar }] : undefined,
        },
        twitter: {
            card: profile.avatar ? 'summary' : 'summary_large_image',
            title,
            description,
            images: profile.avatar ? [profile.avatar] : undefined,
        },
    };
}

export default function ProfilePage() {
    return <ProfileClient />;
}
