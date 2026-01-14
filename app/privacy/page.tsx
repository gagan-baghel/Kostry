'use client';

import { Navbar } from '@/components/layout/Navbar';

export default function PrivacyPage() {
    return (
        <div className="min-h-screen bg-background">
            <Navbar />

            <div className="container mx-auto px-4 py-12 md:py-20 max-w-4xl">
                <div className="space-y-8">
                    <div className="border-b border-border pb-8">
                        <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4">Privacy Policy</h1>
                        <p className="text-xl text-muted-foreground">Last updated: {new Date().toLocaleDateString()}</p>
                    </div>

                    <div className="space-y-8 text-foreground leading-relaxed">
                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">1. Information We Collect</h2>
                            <p className="text-muted-foreground">
                                At Kostry, we believe in minimal data collection. We collect only what is necessary to provide you with a seamless collaborative storytelling experience.
                            </p>
                            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                                <li>Account information (username, email address)</li>
                                <li>Content you create (stories, chapters, comments)</li>
                                <li>Usage data (reading history, interaction with stories)</li>
                            </ul>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">2. How We Use Your Information</h2>
                            <p className="text-muted-foreground">
                                We use your information to:
                            </p>
                            <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                                <li>Provide, maintain, and improve our services</li>
                                <li>Personalize your reading and writing experience</li>
                                <li>Communicate with you about updates and community announcements</li>
                                <li>Detect and prevent abuse or security incidents</li>
                            </ul>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">3. Content Ownership</h2>
                            <p className="text-muted-foreground">
                                As a collaborative platform, content ownership is a core part of our philosophy. When you contribute a chapter or branch to a story, you grant Kostry a license to display and distribute your work as part of the platform. However, you retain moral rights to your original contributions.
                            </p>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">4. Data Security</h2>
                            <p className="text-muted-foreground">
                                We implement appropriate technical and organizational measures to protect your personal data against unauthorized access, alteration, disclosure, or destruction.
                            </p>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-2xl font-bold text-primary">5. Contact Us</h2>
                            <p className="text-muted-foreground">
                                If you have any questions about this Privacy Policy, please contact us at privacy@kostry.com.
                            </p>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
}
