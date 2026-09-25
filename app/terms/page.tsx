import { MainLayout } from '@/components/layout/MainLayout';
import { FileText, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { DEFAULT_OG_IMAGE } from '@/lib/site';

export const metadata = {
    title: 'Terms of Service | Kostry',
    description: 'Read the terms and conditions for using the Kostry platform.',
    alternates: { canonical: '/terms' },
    openGraph: {
        type: 'website',
        siteName: 'Kostry',
        url: '/terms',
        title: 'Terms of Service | Kostry',
        description: 'Read the terms and conditions for using the Kostry platform.',
        images: [DEFAULT_OG_IMAGE],
    },
};

export default function TermsPage() {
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
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">Terms of Service</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">Last updated: January 2026</p>
                    </div>
                    <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                {/* Content */}
                <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
                    {/* Intro Card */}
                    <div className="bg-card/30 border border-border p-4 sm:p-6 rounded-2xl">
                        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                            Welcome to Kostry! By using our platform, you agree to these terms. Please read them carefully.
                        </p>
                    </div>

                    {/* Section 1 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">1</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Acceptance of Terms</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            By accessing or using Kostry, you agree to be bound by these Terms of Service and all applicable laws and regulations. If you do not agree with any of these terms, you are prohibited from using or accessing this site.
                        </p>
                    </section>

                    {/* Section 2 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">2</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">User Conduct</h2>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Kostry is a community for collaborative creativity. You agree not to:
                        </p>
                        <ul className="space-y-2 text-sm text-muted-foreground ml-4">
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Post content that is illegal, harmful, or offensive</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Harass, bully, or intimidate other users</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Impersonate others or misrepresent your affiliation</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary mt-1">•</span>
                                <span>Attempt to disrupt or compromise the integrity of the platform</span>
                            </li>
                        </ul>
                    </section>

                    {/* Section 3 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">3</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Intellectual Property</h2>
                        </div>
                        <p className="text-sm text-muted-foreground mb-3">
                            Kostry operates on a unique model of collaborative storytelling:
                        </p>
                        <div className="space-y-3 pl-3 border-l-2 border-primary/30">
                            <div>
                                <h3 className="text-sm font-bold text-foreground">Original Stories</h3>
                                <p className="text-sm text-muted-foreground">
                                    The original creator of a story retains ownership of the initial concept and first chapter.
                                </p>
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-foreground">Paths and Continuations</h3>
                                <p className="text-sm text-muted-foreground">
                                    By submitting an episode or path to an existing story, you grant Kostry and other users a non-exclusive, worldwide, royalty-free license to use, reproduce, modify, adapt, publish, and display such content in connection with the story.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Section 4 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">4</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Disclaimer</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            The materials on Kostry are provided on an 'as is' basis. Kostry makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.
                        </p>
                    </section>

                    {/* Section 5 */}
                    <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3 mb-6">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary">5</div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">Governing Law</h2>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            These terms and conditions are governed by and construed in accordance with the laws, and you irrevocably submit to the exclusive jurisdiction of the courts in that location.
                        </p>
                    </section>
                </div>
            </div>
        </MainLayout>
    );
}
