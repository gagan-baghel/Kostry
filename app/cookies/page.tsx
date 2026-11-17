import { Cookie } from 'lucide-react';
import { DEFAULT_OG_IMAGE } from '@/lib/site';
import { ContactLink, LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata = {
    title: 'Cookie Policy | Kostry',
    description: 'The two cookies Kostry uses, what else is stored on your device, and why there is no cookie banner.',
    alternates: { canonical: '/cookies' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/cookies',
        title: 'Cookie Policy | Kostry',
        description:
            'The two cookies Kostry uses, what else is stored on your device, and why there is no cookie banner.',
        images: [DEFAULT_OG_IMAGE],
    },
};

export default function CookiesPage() {
    return (
        <LegalPage
            title="Cookie Policy"
            updated="September 27, 2026"
            icon={Cookie}
            intro={
                <p>
                    Kostry uses as few cookies as possible: two, both needed for signing in. We don&rsquo;t use
                    advertising or tracking cookies, which is why you don&rsquo;t see a cookie banner.
                </p>
            }
        >
            <LegalSection n={1} title="Cookies we set">
                <LegalList
                    items={[
                        <>
                            <code className="text-foreground">kostry_session</code> keeps you signed in. Scripts on the
                            page can&rsquo;t read it, it is only sent to Kostry, and it expires after 7 days or when you
                            sign out.
                        </>,
                        <>
                            <code className="text-foreground">kostry_signed_in</code> holds only the value
                            &ldquo;1&rdquo; while you are signed in, so pages can show your signed-in view before they
                            finish loading. It contains no personal data and expires with your session.
                        </>,
                    ]}
                />
            </LegalSection>

            <LegalSection n={2} title="Analytics without cookies">
                <p>
                    We count page views with Vercel Web Analytics, which sets no cookies and does not follow you across
                    other websites.
                </p>
            </LegalSection>

            <LegalSection n={3} title="Google sign-in">
                <p>
                    The &ldquo;Continue with Google&rdquo; button is loaded from Google, which may set its own cookies
                    under{' '}
                    <a
                        href="https://policies.google.com/technologies/cookies"
                        className="text-primary hover:underline font-medium"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Google&rsquo;s cookie policy
                    </a>
                    .
                </p>
            </LegalSection>

            <LegalSection n={4} title="Other storage on your device">
                <LegalList
                    items={[
                        <>
                            <strong className="text-foreground">Drafts:</strong> while you write a story or chapter,
                            your unsent draft is saved in your browser&rsquo;s local storage so it survives a closed
                            tab. It never leaves your device until you publish, and it is removed when you do.
                        </>,
                        <>
                            <strong className="text-foreground">Read counts:</strong> session storage remembers which
                            chapters you opened in the current tab, so a read isn&rsquo;t counted twice. It clears when
                            you close the tab.
                        </>,
                        <>
                            <strong className="text-foreground">Offline copies:</strong> pages you visit are cached by
                            our service worker so Kostry keeps working without a connection.
                        </>,
                    ]}
                />
            </LegalSection>

            <LegalSection n={5} title="Your choices">
                <p>
                    You can block or delete cookies and site data in your browser settings. If you block{' '}
                    <code className="text-foreground">kostry_session</code>, you won&rsquo;t be able to sign in. Because
                    we only use cookies that are strictly necessary, we don&rsquo;t need to ask for consent.
                </p>
            </LegalSection>

            <LegalSection n={6} title="Contact">
                <p>
                    Questions about cookies: <ContactLink />.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
