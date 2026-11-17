import type { LucideIcon } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { CONTACT_EMAIL } from '@/lib/site';

/** Shared frame for /privacy, /terms and /cookies. */
export function LegalPage({
    title,
    updated,
    icon: Icon,
    intro,
    children,
}: {
    title: string;
    updated: string;
    icon: LucideIcon;
    intro: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4">
                    <Button asChild variant="ghost" size="icon" className="rounded-full h-8 w-8 sm:h-9 sm:w-9">
                        <Link href="/" aria-label="Back to home">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">{title}</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">Last updated: {updated}</p>
                    </div>
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 mb-6">
                    <div className="bg-card/30 border border-border p-4 sm:p-6 rounded-2xl text-sm sm:text-base text-muted-foreground leading-relaxed space-y-3">
                        {intro}
                    </div>
                    {children}
                </div>
            </div>
        </MainLayout>
    );
}

export function LegalSection({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
    return (
        <section className="bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3 text-sm text-muted-foreground leading-relaxed">
            <div className="flex items-center gap-2">
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs sm:text-sm font-bold text-primary shrink-0">
                    {n}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-foreground">{title}</h2>
            </div>
            {children}
        </section>
    );
}

export function LegalList({ items }: { items: React.ReactNode[] }) {
    return (
        <ul className="space-y-2 ml-4">
            {items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                    <span className="text-primary mt-0.5">•</span>
                    <span>{item}</span>
                </li>
            ))}
        </ul>
    );
}

export function ContactLink() {
    return (
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline font-medium">
            {CONTACT_EMAIL}
        </a>
    );
}
