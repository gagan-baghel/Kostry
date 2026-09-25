import { MainLayout } from '@/components/layout/MainLayout';
import { Shield, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { DEFAULT_OG_IMAGE } from '@/lib/site';

export const metadata = {
    title: 'Privacy Policy | Kostry',
    description: 'Learn how Kostry collects, uses, and protects your information.',
    alternates: { canonical: '/privacy' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/privacy',
        title: 'Privacy Policy | Kostry',
        description: 'Learn how Kostry collects, uses, and protects your information.',
        images: [DEFAULT_OG_IMAGE],
    },
};

export default function PrivacyPage() {
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4">
                    <Button asChild variant="ghost" size="icon" className="rounded-full h-8 w-8 sm:h-9 sm:w-9">
                        <Link href="/" aria-label="Back to home">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Privacy Policy</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">Last updated: January 2026</p>
                    </div>
                    <Shield className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                {/* Content */}
                <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
                    {/* Intro Card */}
                    <div className="bg-card/30 border border-border p-4 sm:p-6 rounded-2xl">
                        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                            At Kostry, we believe in minimal data collection and respect your privacy. This policy explains how we collect, use, and protect your information.
                        </p>
                    </div>

                    {/* Section 1 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">1</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Information We Collect</h2>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            We collect only what is necessary to provide you with a seamless collaborative storytelling experience:
                        </p>
                        <ul className="space-y-2 text-sm text-muted-foreground ml-4">
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Account information (username, email address)</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Content you create (stories, chapters, comments)</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Usage data (reading history, interaction with stories)</span>
                            </li>
                        </ul>
                    </section>

                    {/* Section 2 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">2</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">How We Use Your Information</h2>
                        </div>
                        <p className="text-sm text-muted-foreground">We use your information to:</p>
                        <ul className="space-y-2 text-sm text-muted-foreground ml-4">
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Provide, maintain, and improve our services</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Personalize your reading and writing experience</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Communicate with you about updates and community announcements</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Detect and prevent abuse or security incidents</span>
                            </li>
                        </ul>
                    </section>

                    {/* Section 3 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">3</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Content Ownership</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            As a collaborative platform, content ownership is a core part of our philosophy. When you contribute a chapter or branch to a story, you grant Kostry a license to display and distribute your work as part of the platform. However, you retain moral rights to your original contributions.
                        </p>
                    </section>

                    {/* Section 4 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">4</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Data Security</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            We implement appropriate technical and organizational measures to protect your personal data against unauthorized access, alteration, disclosure, or destruction.
                        </p>
                    </section>

                    {/* Section 5 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3 mb-6">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">5</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Contact Us</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            If you have any questions about this Privacy Policy, please contact us at{' '}
                            <a href="mailto:privacy@kostry.com" className="text-primary hover:underline font-medium">
                                privacy@kostry.com
                            </a>
                        </p>
                    </section>
                </div>
            </div>
        </MainLayout>
    );
}
