import { getGoogleClientId, isGoogleSwipeEnabled } from '@/lib/auth/google';
import LoginPageClient from './LoginPageClient';

type LoginPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function normalizeNext(searchParams: Record<string, string | string[] | undefined>) {
    const value = searchParams.next;
    const nextUrl = Array.isArray(value) ? value[0] : value;

    if (!nextUrl || !nextUrl.startsWith('/') || nextUrl.startsWith('//')) {
        return '/';
    }

    return nextUrl;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
    let googleClientId: string | null = null;

    try {
        googleClientId = getGoogleClientId();
    } catch (error) {
        console.error('Google auth is not configured for the login page:', error);
    }

    return <LoginPageClient swipeEnabled={isGoogleSwipeEnabled()} googleClientId={googleClientId} nextUrl={normalizeNext(await searchParams)} />;
}
