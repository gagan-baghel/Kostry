'use client';

import { Navbar } from '@/components/layout/Navbar';

export default function TermsPage() {
    return (
        <div className="min-h-screen bg-background">
            <Navbar />

            <div className="container mx-auto px-4 py-12 md:py-20 max-w-4xl">
                <div className="space-y-8">
                    <div className="border-b border-border pb-8">
                        <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4">Terms of Service</h1>
                        <p className="text-xl text-muted-foreground">Last updated: {new Date().toLocaleDateString()}</p>
                    </div>

                    <div className="space-y-8 text-foreground leading-relaxed">
                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">1. Acceptance of Terms</h2>
                            <p className="text-muted-foreground">
                                By accessing or using Kostry, you agree to be bound by these Terms of Service and all applicable laws and regulations. If you do not agree with any of these terms, you are prohibited from using or accessing this site.
                            </p>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">2. User Conduct</h2>
                            <p className="text-muted-foreground">
                                Kostry is a community for collaborative creativity. You agree not to:
                            </p>
                            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                                <li>Post content that is illegal, harmful, or offensive</li>
                                <li>Harass, bully, or intimidate other users</li>
                                <li>Impersonate others or misrepresent your affiliation</li>
                                <li>Attempt to disrupt or compromise the integrity of the platform</li>
                            </ul>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">3. Intellectual Property regarding Collaborative Works</h2>
                            <p className="text-muted-foreground">
                                Kostry operates on a unique model of collaborative storytelling.
                            </p>
                            <div className="pl-4 border-l-2 border-primary/30 space-y-2">
                                <p className="text-muted-foreground">
                                    <strong>Original Stories:</strong> The original creator of a story retains ownership of the initial concept and first chapter.
                                </p>
                                <p className="text-muted-foreground">
                                    <strong>Branches and Contributions:</strong> By submitting a chapter or branch to an existing story, you grant Kostry and other users a non-exclusive, worldwide, royalty-free license to use, reproduce, modify, adapt, publish, and display such content in connection with the story.
                                </p>
                            </div>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">4. Disclaimer</h2>
                            <p className="text-muted-foreground">
                                The materials on Kostry are provided on an 'as is' basis. Kostry makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.
                            </p>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">5. Governing Law</h2>
                            <p className="text-muted-foreground">
                                These terms and conditions are governed by and construed in accordance with the laws, and you irrevocably submit to the exclusive jurisdiction of the courts in that location.
                            </p>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
}
