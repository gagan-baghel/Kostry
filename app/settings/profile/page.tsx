import ProfileSettingsClient from './ProfileSettingsClient';

// Force dynamic rendering to prevent build-time prerendering
export const dynamic = 'force-dynamic';

type ProfileSettingsPageProps = {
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

export default async function ProfileSettingsPage({ searchParams }: ProfileSettingsPageProps) {
    const resolvedSearchParams = await searchParams;
    const onboardingValue = resolvedSearchParams.onboarding;
    const onboardingMode = (Array.isArray(onboardingValue) ? onboardingValue[0] : onboardingValue) === '1';

    return (
        <ProfileSettingsClient
            onboardingMode={onboardingMode}
            nextUrl={normalizeNext(resolvedSearchParams)}
        />
    );
}
