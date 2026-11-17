import { getGoogleClientId, isGoogleSwipeEnabled } from '@/lib/auth/google';
import LoginPageClient from './LoginPageClient';
import { log } from '@/lib/log';
import { safeRedirectPath } from '@/lib/utils/safe-url';

type LoginPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function normalizeNext(searchParams: Record<string, string | string[] | undefined>) {
    const value = searchParams.next;
    return safeRedirectPath(Array.isArray(value) ? value[0] : value);
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
    let googleClientId: string | null = null;

    try {
        googleClientId = getGoogleClientId();
    } catch (error) {
        log.error('login.google_not_configured', { error });
    }

    return (
        <LoginPageClient
            swipeEnabled={isGoogleSwipeEnabled()}
            googleClientId={googleClientId}
            nextUrl={normalizeNext(await searchParams)}
        />
    );
}
