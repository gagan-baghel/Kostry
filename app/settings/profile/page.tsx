import ProfileSettingsClient from './ProfileSettingsClient';
import { safeRedirectPath } from '@/lib/utils/safe-url';

// Force dynamic rendering to prevent build-time prerendering
export const dynamic = 'force-dynamic';

type ProfileSettingsPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function normalizeNext(searchParams: Record<string, string | string[] | undefined>) {
    const value = searchParams.next;
    return safeRedirectPath(Array.isArray(value) ? value[0] : value);
}

export default async function ProfileSettingsPage({ searchParams }: ProfileSettingsPageProps) {
    const resolvedSearchParams = await searchParams;
    const onboardingValue = resolvedSearchParams.onboarding;
    const onboardingMode = (Array.isArray(onboardingValue) ? onboardingValue[0] : onboardingValue) === '1';

    return <ProfileSettingsClient onboardingMode={onboardingMode} nextUrl={normalizeNext(resolvedSearchParams)} />;
}
