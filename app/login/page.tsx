import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE_NAME } from '@/lib/auth/session';
import { needsProfileCompletion, onboardingHref } from '@/lib/auth/user';
import { getUserFromSessionToken } from '@/lib/middleware/auth';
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
    const nextUrl = normalizeNext(await searchParams);

    // Already signed in: leave before any HTML is sent, so the login screen never
    // paints. The client-side check in LoginPageClient only covers a session that
    // appears after this render (signing in on this page).
    const user = await getUserFromSessionToken((await cookies()).get(AUTH_COOKIE_NAME)?.value).catch(() => null);
    if (user) redirect(needsProfileCompletion(user) ? onboardingHref(nextUrl) : nextUrl);

    let googleClientId: string | null = null;

    try {
        googleClientId = getGoogleClientId();
    } catch (error) {
        log.error('login.google_not_configured', { error });
    }

    return <LoginPageClient swipeEnabled={isGoogleSwipeEnabled()} googleClientId={googleClientId} nextUrl={nextUrl} />;
}
