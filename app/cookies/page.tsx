import { MainLayout } from '@/components/layout/MainLayout';
import { Cookie, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { DEFAULT_OG_IMAGE } from '@/lib/site';

export const metadata = {
    title: 'Cookie Policy | Kostry',
    description: 'Learn how Kostry uses cookies and similar technologies.',
    alternates: { canonical: '/cookies' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/cookies',
        title: 'Cookie Policy | Kostry',
        description: 'Learn how Kostry uses cookies and similar technologies.',
        images: [DEFAULT_OG_IMAGE],
    },
};

export default function CookiePolicyPage() {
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
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Cookie Policy</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">Last updated: January 2026</p>
                    </div>
                    <Cookie className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                {/* Content */}
                <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
                    {/* Intro Card */}
                    <div className="bg-card/30 border border-border p-4 sm:p-6 rounded-2xl">
                        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                            This Cookie Policy explains how Kostry uses cookies and similar technologies to recognize you when you visit our platform. It explains what these technologies are and why we use them, as well as your rights to control our use of them.
                        </p>
                    </div>

                    {/* Section 1 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">1</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">What Are Cookies?</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Cookies are small text files that are placed on your device when you visit a website. They are widely used to make websites work more efficiently and provide information to website owners. Cookies help us remember your preferences and improve your experience on Kostry.
                        </p>
                    </section>

                    {/* Section 2 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">2</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">How We Use Cookies</h2>
                        </div>
                        <p className="text-sm text-muted-foreground">We use cookies for the following purposes:</p>
                        <ul className="space-y-2 text-sm text-muted-foreground ml-4">
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <div>
                                    <span className="font-semibold text-foreground">Authentication:</span> To keep you logged in and remember your session
                                </div>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <div>
                                    <span className="font-semibold text-foreground">Preferences:</span> To remember your settings and personalization choices
                                </div>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <div>
                                    <span className="font-semibold text-foreground">Analytics:</span> To understand how you use our platform and improve our services
                                </div>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <div>
                                    <span className="font-semibold text-foreground">Security:</span> To detect and prevent fraudulent activity and abuse
                                </div>
                            </li>
                        </ul>
                    </section>

                    {/* Section 3 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">3</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Types of Cookies We Use</h2>
                        </div>
                        <div className="space-y-4">
                            <div className="bg-background/50 p-3 sm:p-4 rounded-xl border border-border/30">
                                <h3 className="text-sm font-bold text-foreground mb-2">Essential Cookies</h3>
                                <p className="text-xs sm:text-sm text-muted-foreground">
                                    These cookies are necessary for the website to function and cannot be switched off. They are usually only set in response to actions made by you, such as logging in or filling in forms.
                                </p>
                            </div>
                            <div className="bg-background/50 p-3 sm:p-4 rounded-xl border border-border/30">
                                <h3 className="text-sm font-bold text-foreground mb-2">Performance Cookies</h3>
                                <p className="text-xs sm:text-sm text-muted-foreground">
                                    These cookies allow us to count visits and traffic sources so we can measure and improve the performance of our site. They help us know which pages are the most and least popular.
                                </p>
                            </div>
                            <div className="bg-background/50 p-3 sm:p-4 rounded-xl border border-border/30">
                                <h3 className="text-sm font-bold text-foreground mb-2">Functionality Cookies</h3>
                                <p className="text-xs sm:text-sm text-muted-foreground">
                                    These cookies enable the website to provide enhanced functionality and personalization, such as remembering your reading preferences and theme choices.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Section 4 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">4</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Third-Party Cookies</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            We may use third-party services such as analytics providers that may set cookies on your device. These cookies are governed by the privacy policies of these third parties. We currently use:
                        </p>
                        <ul className="space-y-2 text-sm text-muted-foreground ml-4">
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Analytics services to understand user behavior and improve our platform</span>
                            </li>
                        </ul>
                    </section>

                    {/* Section 5 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">5</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Your Cookie Choices</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            You have the right to decide whether to accept or reject cookies. You can exercise your cookie preferences by:
                        </p>
                        <ul className="space-y-2 text-sm text-muted-foreground ml-4">
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Setting your browser to refuse all cookies or to indicate when a cookie is being sent</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Deleting cookies from your browser at any time</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Using browser privacy or incognito mode</span>
                            </li>
                        </ul>
                        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mt-3 bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg">
                            <span className="font-semibold text-amber-500">Note:</span> If you choose to reject cookies, some features of our platform may not function properly, and you may not be able to access certain parts of the website.
                        </p>
                    </section>

                    {/* Section 6 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">6</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Updates to This Policy</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            We may update this Cookie Policy from time to time to reflect changes in our practices or for other operational, legal, or regulatory reasons. We encourage you to review this page periodically for the latest information on our cookie practices.
                        </p>
                    </section>

                    {/* Section 7 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3 mb-6">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">7</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Contact Us</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            If you have any questions about our use of cookies, please contact us at{' '}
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
