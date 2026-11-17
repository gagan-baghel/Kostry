import { Shield } from 'lucide-react';
import Link from 'next/link';
import { DEFAULT_OG_IMAGE } from '@/lib/site';
import { ContactLink, LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata = {
    title: 'Privacy Policy | Kostry',
    description: 'What Kostry collects, why, who it is shared with, and how to delete your account.',
    alternates: { canonical: '/privacy' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/privacy',
        title: 'Privacy Policy | Kostry',
        description: 'What Kostry collects, why, who it is shared with, and how to delete your account.',
        images: [DEFAULT_OG_IMAGE],
    },
};

export default function PrivacyPage() {
    return (
        <LegalPage
            title="Privacy Policy"
            updated="October 25, 2026"
            icon={Shield}
            intro={
                <p>
                    This policy explains what Kostry collects when you read, write and sign in, why we collect it, who
                    we share it with, and the choices you have. Kostry is run by the Kostry team (&ldquo;we&rdquo;).
                    Questions go to <ContactLink />.
                </p>
            }
        >
            <LegalSection n={1} title="What we collect">
                <LegalList
                    items={[
                        <>
                            <strong className="text-foreground">From Google when you sign in:</strong> your name, email
                            address, profile photo and Google account ID. We never see your Google password.
                        </>,
                        <>
                            <strong className="text-foreground">Profile details you add:</strong> username, display
                            name, bio, location, website and, if you choose to give it, your date of birth.
                        </>,
                        <>
                            <strong className="text-foreground">What you publish:</strong> stories, chapters, comments,
                            and pitches (chapters you submit to someone else&rsquo;s story).
                        </>,
                        <>
                            <strong className="text-foreground">Your activity:</strong> likes, bookmarks, follows,
                            comment votes, reports you file, which stories and chapters you open and how long you read,
                            and feed feedback such as &ldquo;not interested&rdquo; or muting an author.
                        </>,
                        <>
                            <strong className="text-foreground">Technical data:</strong> IP address, browser and device
                            type, and request logs. We use IP addresses to stop abuse (rate limiting), and our host
                            keeps short-lived server logs.
                        </>,
                        <>
                            <strong className="text-foreground">Analytics:</strong> aggregate page-view statistics from
                            Vercel Web Analytics, which uses no cookies and does not identify you.
                        </>,
                    ]}
                />
            </LegalSection>

            <LegalSection n={2} title="How we use it">
                <LegalList
                    items={[
                        'To run your account and show your work under your name.',
                        'To recommend stories and writers (For You, More like this, Who to follow) based on what you read, like and follow.',
                        'To send in-app notifications, such as replies, new followers and decisions on your pitches.',
                        'To keep Kostry safe: preventing spam and abuse, handling reports, and enforcing our Terms.',
                        'To understand overall usage so we can fix and improve Kostry.',
                    ]}
                />
                <p>
                    We do not sell your personal data and we do not show ads. We don&rsquo;t send marketing email; if we
                    ever need to reach you about your account or a legal matter, we use the email address from your
                    Google account.
                </p>
            </LegalSection>

            <LegalSection n={3} title="What is public">
                <p>
                    Your username, display name, profile photo, bio, location, website, join date, and everything you
                    publish can be seen by anyone, including search engines and AI search tools that index public pages.
                    People who follow you may also see stories you liked, shown as &ldquo;Liked by @you&rdquo; in their
                    For You feed. Your email address and date of birth are never shown publicly.
                </p>
            </LegalSection>

            <LegalSection n={4} title="Who we share it with">
                <LegalList
                    items={[
                        <>
                            <strong className="text-foreground">Service providers</strong> that run Kostry for us and
                            may use the data only to provide their service: Vercel (hosting), MongoDB Atlas (database)
                            and Google (sign-in).
                        </>,
                        <>
                            <strong className="text-foreground">Other people</strong> see what you publish, as described
                            above.
                        </>,
                        <>
                            <strong className="text-foreground">Authorities</strong>, when the law or a valid legal
                            order requires it, or when needed to protect someone&rsquo;s safety.
                        </>,
                        <>
                            <strong className="text-foreground">A new owner</strong>, if Kostry is ever merged or sold.
                            This policy would continue to apply and we would tell you first.
                        </>,
                    ]}
                />
                <p>Our providers may store and process data in countries other than yours.</p>
            </LegalSection>

            <LegalSection n={5} title="Cookies and storage on your device">
                <p>
                    We use two cookies, both needed for signing in, and no advertising or tracking cookies. Unsent
                    drafts are kept in your browser so a closed tab doesn&rsquo;t lose your writing. Details are in our{' '}
                    <Link href="/cookies" className="text-primary hover:underline font-medium">
                        Cookie Policy
                    </Link>
                    .
                </p>
            </LegalSection>

            <LegalSection n={6} title="How long we keep it">
                <LegalList
                    items={[
                        'Account and profile data, reading history and feed signals: until you delete your account.',
                        'Published content: until you delete it. If you delete your account, it stays without your name (see section 7).',
                        'Notifications: 180 days after they were sent or last read.',
                        'Rate-limit records: minutes to hours. Server logs: a short period set by our host.',
                        'Reports: as long as needed to handle them and keep the community safe.',
                        'Backups: deleted copies disappear as our database backups roll over.',
                    ]}
                />
            </LegalSection>

            <LegalSection n={7} title="Deleting your account">
                <p>
                    Go to{' '}
                    <Link href="/settings/profile" className="text-primary hover:underline font-medium">
                        Settings
                    </Link>{' '}
                    and choose <strong className="text-foreground">Delete account</strong>. It takes effect immediately:
                </p>
                <LegalList
                    items={[
                        <>
                            <strong className="text-foreground">Erased:</strong> your Google ID, email address, name,
                            photo, bio, location, website and date of birth, plus your bookmarks, reading history,
                            follows and notifications. You are signed out everywhere.
                        </>,
                        <>
                            <strong className="text-foreground">Kept without your name:</strong> stories, chapters and
                            comments you published stay online and are shown as &ldquo;Anonymous&rdquo;, because other
                            writers&rsquo; chapters build on them. Likes and votes you gave remain in the counts but are
                            no longer linked to anything that identifies you.
                        </>,
                    ]}
                />
                <p>
                    Pages that were cached before you deleted your account refresh within an hour. If you want something
                    gone for good, delete it before you delete your account (a chapter that others have continued can be
                    archived instead), or email us. You can sign up again later with the same Google account; you will
                    start with a fresh profile.
                </p>
            </LegalSection>

            <LegalSection n={8} title="Your rights">
                <LegalList
                    items={[
                        'See and correct your profile at any time in Settings.',
                        'Delete your account as described above.',
                        <>
                            Ask for a copy of your data, or make any other privacy request, by emailing <ContactLink />.
                            We reply within 30 days.
                        </>,
                        'Depending on where you live (for example under India’s Digital Personal Data Protection Act, 2023 or the EU/UK GDPR), you may have further rights, including the right to complain to a data protection authority.',
                    ]}
                />
            </LegalSection>

            <LegalSection n={9} title="Children">
                <p>
                    Kostry is not for children under 13. If you are under 18, you need a parent or guardian&rsquo;s
                    permission to use Kostry. If you believe a child under 13 has an account, email us and we will
                    delete it.
                </p>
            </LegalSection>

            <LegalSection n={10} title="Security">
                <p>
                    Sign-in is handled by Google, so we never store passwords. Traffic is encrypted with HTTPS, and your
                    session cookie cannot be read by scripts on the page. No system is perfectly secure; if a breach
                    affects your data, we will tell you and the relevant authorities as the law requires.
                </p>
            </LegalSection>

            <LegalSection n={11} title="Changes to this policy">
                <p>
                    When we change this policy we update the date at the top. For significant changes we also show a
                    notice on the site before they take effect.
                </p>
            </LegalSection>

            <LegalSection n={12} title="Contact and Grievance Officer">
                <p>
                    For privacy questions, requests and complaints, including complaints under India&rsquo;s Information
                    Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, write to our
                    Grievance Officer at <ContactLink />. We acknowledge complaints within 24 hours and resolve them
                    within 15 days.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
