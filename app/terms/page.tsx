import { FileText } from 'lucide-react';
import Link from 'next/link';
import { DEFAULT_OG_IMAGE } from '@/lib/site';
import { ContactLink, LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata = {
    title: 'Terms of Service | Kostry',
    description:
        'The rules for using Kostry: who can join, who owns what you write, what is not allowed, and how disputes work.',
    alternates: { canonical: '/terms' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/terms',
        title: 'Terms of Service | Kostry',
        description:
            'The rules for using Kostry: who can join, who owns what you write, what is not allowed, and how disputes work.',
        images: [DEFAULT_OG_IMAGE],
    },
};

export default function TermsPage() {
    return (
        <LegalPage
            title="Terms of Service"
            updated="September 27, 2026"
            icon={FileText}
            intro={
                <p>
                    These terms are the agreement between you and Kostry. By signing in or otherwise using Kostry, you
                    agree to them and to our{' '}
                    <Link href="/privacy" className="text-primary hover:underline font-medium">
                        Privacy Policy
                    </Link>
                    . If you don&rsquo;t agree, please don&rsquo;t use Kostry.
                </p>
            }
        >
            <LegalSection n={1} title="Who can use Kostry">
                <LegalList
                    items={[
                        'You must be at least 13 years old.',
                        'If you are under 18, a parent or guardian must agree to these terms on your behalf.',
                        'One person per account. Keep your Google account secure; you are responsible for what happens on your Kostry account.',
                        'You may not use Kostry if we have banned you before.',
                    ]}
                />
            </LegalSection>

            <LegalSection n={2} title="Your content">
                <p>You keep ownership of what you write.</p>
                <p>
                    By posting on Kostry you give us a worldwide, non-exclusive, royalty-free license to host, store,
                    copy, display and distribute your content, and to adapt its format (for example excerpts in link
                    previews, feeds and search results), in order to run and promote Kostry. You also let other users
                    read your content on Kostry and write their own chapters that continue from yours.
                </p>
                <p>
                    This license ends when you delete the content, except for copies in backups while they roll over and
                    content that stays online after you delete your account (see section 3).
                </p>
                <p>You promise that you have the right to post what you post and that it follows these terms.</p>
            </LegalSection>

            <LegalSection n={3} title="Writing together">
                <LegalList
                    items={[
                        'A story’s creator controls its main storyline: they decide which pitches join it, and can archive chapters in it.',
                        'Continuing someone’s story gives you no rights in their chapters, characters or world outside Kostry, and they get no rights in your chapters beyond these terms.',
                        'Once another writer has continued your chapter, you can archive it but not delete it, because later chapters depend on it.',
                        'If you delete your account, the stories, chapters and comments you published stay online as “Anonymous”.',
                    ]}
                />
            </LegalSection>

            <LegalSection n={4} title="What is not allowed">
                <p>
                    Fiction can explore dark themes, but these lines apply however a post is framed. Do not post or
                    share:
                </p>
                <LegalList
                    items={[
                        'Anything you don’t have the rights to, including other people’s writing.',
                        'Sexual content involving minors, in any form, including fiction.',
                        'Pornographic or sexually explicit material, or anything that invades someone’s privacy, including their bodily privacy.',
                        'Harassment, threats, bullying, or content that attacks people for their race, ethnicity, religion, caste, gender, sexual orientation, disability or similar traits.',
                        'Content that promotes violence or hatred between groups, encourages self-harm, or is otherwise harmful to children.',
                        'Impersonation of a real person or organisation, or anything that misleads people about where it came from, or presents information you know to be false as fact.',
                        'Content that promotes gambling or money laundering, or otherwise breaks the law.',
                        'Content that threatens the unity, integrity, defence, security or sovereignty of India, its friendly relations with other countries, or public order.',
                        'Spam, malware, scraping or automated access that disrupts Kostry, attempts to get around our security, or ways of evading a ban.',
                    ]}
                />
            </LegalSection>

            <LegalSection n={5} title="Moderation">
                <p>
                    We may remove content, limit features, or suspend or ban accounts that break these terms or the law,
                    or to protect people. We usually tell you why, but we may act without notice when safety or the law
                    requires it. To appeal a decision, email <ContactLink />.
                </p>
                <p>
                    We don&rsquo;t review everything before it is posted, and we don&rsquo;t endorse what users write.
                </p>
            </LegalSection>

            <LegalSection n={6} title="Reports and grievances">
                <p>
                    Use the Report option on any story, chapter, comment or profile, or write to our Grievance Officer
                    at <ContactLink />. We acknowledge complaints within 24 hours and resolve them within 15 days.
                    Intimate images shared without consent, and impersonation of that kind, are removed within 24 hours
                    of a complaint.
                </p>
            </LegalSection>

            <LegalSection n={7} title="Copyright complaints">
                <p>
                    If you believe something on Kostry copies your work, email <ContactLink /> with:
                </p>
                <LegalList
                    items={[
                        'your name and contact details;',
                        'the work you own;',
                        'the link to each page on Kostry that copies it;',
                        'a statement that you believe in good faith the use is not authorised; and',
                        'a statement that your notice is accurate and that you are the owner or authorised to act for them.',
                    ]}
                />
                <p>
                    We remove the content and tell the person who posted it, who may reply with a counter-notice.
                    Accounts that repeatedly infringe are closed.
                </p>
            </LegalSection>

            <LegalSection n={8} title="Ending your account">
                <p>
                    You can delete your account at any time in{' '}
                    <Link href="/settings/profile" className="text-primary hover:underline font-medium">
                        Settings
                    </Link>
                    ; the Privacy Policy explains what is erased and what stays. We may suspend or close accounts as
                    described in section 5. Sections 2 and 3 (for content that stays online) and 9 to 12 continue to
                    apply after your account ends.
                </p>
            </LegalSection>

            <LegalSection n={9} title="Disclaimers">
                <p>
                    Kostry is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any
                    kind, including merchantability, fitness for a particular purpose, non-infringement, or
                    uninterrupted service. Content is the responsibility of the person who posted it; we don&rsquo;t
                    verify it.
                </p>
            </LegalSection>

            <LegalSection n={10} title="Limitation of liability">
                <p>
                    To the extent the law allows, Kostry is not liable for indirect, incidental, special, consequential
                    or punitive damages, or for lost data, profits or goodwill. Because Kostry is free, our total
                    liability for any claim is limited to ₹1,000. Nothing in these terms limits liability that the law
                    does not allow to be limited.
                </p>
            </LegalSection>

            <LegalSection n={11} title="Changes to these terms">
                <p>
                    We may update these terms. The date at the top shows the current version, and for significant
                    changes we show a notice on the site before they take effect. If you keep using Kostry after that,
                    you accept the updated terms.
                </p>
            </LegalSection>

            <LegalSection n={12} title="Governing law">
                <p>
                    These terms are governed by the laws of India, and the courts of India have exclusive jurisdiction
                    over any dispute about them. If you use Kostry as a consumer elsewhere, you keep any protections of
                    your local law that cannot be waived.
                </p>
            </LegalSection>

            <LegalSection n={13} title="Contact">
                <p>
                    Questions about these terms: <ContactLink />.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
