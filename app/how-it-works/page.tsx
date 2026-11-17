import type { Metadata } from 'next';
import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, GitBranch } from 'lucide-react';
import { DEFAULT_OG_IMAGE, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { breadcrumbNode, faqGraph, ORGANIZATION_ID, WEBSITE_ID } from '@/lib/seo/schema';

export const revalidate = 86400;

export const metadata: Metadata = {
    title: 'How branching stories work on Kostry — canonical branches, alternates, merge requests',
    description:
        'A complete guide to branching collaborative fiction on Kostry: how chapter addresses like 3.1 and 3.A work, the difference between canonical and alternate branches, how merge requests promote a chapter to canon, and how to read or write a branch.',
    alternates: { canonical: withSiteUrl('/how-it-works') },
    openGraph: {
        title: 'How branching stories work on Kostry',
        description:
            'Chapter addressing, canonical vs alternate branches, merge requests, and branch maps — the complete mechanics of collaborative branching fiction.',
        url: withSiteUrl('/how-it-works'),
        type: 'article',
        images: [DEFAULT_OG_IMAGE],
        siteName: 'Kostry',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'How branching stories work on Kostry',
        description: 'Chapter addressing, canonical vs alternate branches, merge requests, and branch maps.',
    },
};

/**
 * The explanatory companion to /about.
 *
 * /about answers "what is this"; this page answers "how does it work", which is
 * the question that produces long-tail retrieval matches — someone asking an
 * assistant how collaborative branching fiction handles competing continuations
 * should land here. Written as `TechArticle` because the content is mechanical
 * documentation of a system, and that type does not carry the recency
 * heuristics `Article` does.
 */

const GLOSSARY = [
    {
        term: 'Chapter address',
        definition:
            "The identifier shown on every chapter, such as 1, 3.1, or 3.A. The leading number is the chapter's depth in the story — how many chapters deep this path runs. A dotted number such as 3.1 marks a canonical fork; a letter such as 3.A marks an alternate branch. Two different paths can end up with the same address, so the branch map is the way to see exactly where a chapter sits.",
    },
    {
        term: 'Canonical branch',
        definition:
            "The official mainline of a story, controlled by the story's author. When a story author writes a chapter directly, or accepts a contributor's merge request, that chapter joins the canonical branch.",
    },
    {
        term: 'Alternate branch',
        definition:
            'A permanent, fully readable continuation of a chapter that is not on the mainline. Anyone can write one from any chapter without approval. Alternate branches can themselves be continued, so an alternate can grow into a long path of its own.',
    },
    {
        term: 'Merge request',
        definition:
            "A contributed chapter submitted for inclusion in a story's canonical branch. It stays pending and unlisted until the story author accepts it (promoting it to canon) or rejects it (leaving it published as an alternate branch).",
    },
    {
        term: 'Branch map (universe)',
        definition:
            'The complete tree view of a story showing every chapter as a node, every fork, and the author of each chapter. Reachable from any story at its /universe path.',
    },
    {
        term: 'Open ending',
        definition:
            'A chapter with no continuations yet. Every open ending is an invitation: it is a place where the story genuinely stops and the next reader decides what happens.',
    },
];

const FAQ = [
    {
        question: 'What do the numbers in a Kostry chapter address mean?',
        answer: 'The leading number is how many chapters deep the path runs — chapter 3 is the third chapter along its path. A dotted suffix such as 3.1 indicates a canonical fork, created when a chapter already has a canonical continuation and another is added. A letter suffix such as 3.A indicates an alternate branch written by a reader outside the mainline.',
    },
    {
        question: 'Can I continue a story without permission from its author?',
        answer: 'Yes. Writing an alternate branch from any published chapter requires no approval — it publishes immediately alongside the existing continuations. Approval is only involved when a contributor wants their chapter to become part of the canonical mainline, which happens through a merge request the story author reviews.',
    },
    {
        question: 'What happens to my chapter if the story author rejects my merge request?',
        answer: 'Nothing is deleted. A rejected merge request means the chapter does not join the canonical mainline, but it remains published as an alternate branch under your name, readable by anyone and open for other readers to continue.',
    },
    {
        question: 'Can an alternate branch have its own alternate branches?',
        answer: 'Yes. Branching is recursive. Any chapter, canonical or alternate, can be continued by anyone, so an alternate branch can grow into a long path with its own forks. This is why a mature Kostry story is a tree rather than two or three variants.',
    },
    {
        question: 'How do I read only the main version of a story?',
        answer: 'Follow the canonical branch. A story page lists canonical chapters in order by default, and every chapter page marks its continuations as either mainline or alternate, so reading only the mainline gives you the author-approved version of the story from beginning to end.',
    },
];

export default function HowItWorksPage() {
    const url = withSiteUrl('/how-it-works');

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'TechArticle',
                '@id': `${url}#article`,
                url,
                mainEntityOfPage: url,
                headline: 'How branching stories work on Kostry',
                description: metadata.description as string,
                inLanguage: 'en',
                isPartOf: { '@id': WEBSITE_ID() },
                publisher: { '@id': ORGANIZATION_ID() },
                author: { '@id': ORGANIZATION_ID() },
                about: { '@id': ORGANIZATION_ID() },
                proficiencyLevel: 'Beginner',
            },
            {
                '@type': 'DefinedTermSet',
                '@id': `${url}#glossary`,
                name: 'Kostry branching-fiction glossary',
                inDefinedTermSet: url,
                hasDefinedTerm: GLOSSARY.map((entry) => ({
                    '@type': 'DefinedTerm',
                    name: entry.term,
                    description: entry.definition,
                })),
            },
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'How it works', path: '/how-it-works' },
            ]),
            faqGraph(FAQ),
        ],
    };

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4">
                    <Button asChild variant="ghost" size="icon" className="rounded-full h-8 w-8 sm:h-9 sm:w-9">
                        <Link href="/about" aria-label="Back to about">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">
                            How branching works
                        </h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">
                            Canonical branches, alternates, merge requests
                        </p>
                    </div>
                    <GitBranch className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
                    <div className="bg-card/30 border border-border p-4 sm:p-6 rounded-2xl">
                        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                            On Kostry, a story is a tree of chapters rather than a sequence. This page explains how that
                            tree is addressed, who controls which parts of it, and what happens when two people write
                            the same chapter differently.
                        </p>
                    </div>

                    <section className="reveal bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-4">
                        <h2 className="text-base sm:text-xl font-bold text-foreground">Reading a branching story</h2>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            You read a Kostry story the way you read any other — start at chapter one and continue. The
                            difference appears at the end of each chapter, where instead of a single &ldquo;next&rdquo;
                            link you see every continuation that exists. Mainline continuations are marked{' '}
                            <strong className="text-foreground">Mainline</strong>; reader-written parallel versions are
                            marked <strong className="text-foreground">Alternate</strong>.
                        </p>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            To read the author&apos;s official version, follow only the mainline. To read a different
                            version of events, take an alternate at any fork — it will have its own chapters, its own
                            forks, and possibly its own ending.
                        </p>
                    </section>

                    <section className="reveal bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-4">
                        <h2 className="text-base sm:text-xl font-bold text-foreground">Writing a continuation</h2>
                        <ol className="space-y-3 text-sm text-muted-foreground list-none">
                            {[
                                'Open any published chapter and choose to write the next episode from it. You can branch from any chapter in any story, not only the newest one.',
                                'Write your chapter. It becomes a child node of the chapter you started from, and it is attributed to you.',
                                'If the story allows direct contributions, your chapter publishes immediately as an alternate branch. If the story requires approval, it becomes a pending merge request instead.',
                                'The story author reviews pending merge requests. Accepting one promotes your chapter onto the canonical mainline. Declining leaves it published as an alternate branch under your name.',
                                'Either way your chapter stays readable, and other readers can continue from it — including continuing your alternate branch further.',
                            ].map((step, index) => (
                                <li key={index} className="flex items-start gap-3">
                                    <span className="w-6 h-6 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0">
                                        {index + 1}
                                    </span>
                                    <span className="leading-relaxed pt-0.5">{step}</span>
                                </li>
                            ))}
                        </ol>
                    </section>

                    <section className="reveal bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-4">
                        <h2 className="text-base sm:text-xl font-bold text-foreground">Glossary</h2>
                        <dl className="space-y-4">
                            {GLOSSARY.map((entry) => (
                                <div key={entry.term} className="space-y-1">
                                    <dt className="text-sm sm:text-base font-bold text-foreground">{entry.term}</dt>
                                    <dd className="text-sm text-muted-foreground leading-relaxed">
                                        {entry.definition}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </section>

                    <section className="reveal bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-4">
                        <h2 className="text-base sm:text-xl font-bold text-foreground">Common questions</h2>
                        <div className="space-y-4">
                            {FAQ.map((item) => (
                                <div key={item.question} className="space-y-1.5">
                                    <h3 className="text-sm sm:text-base font-bold text-foreground">{item.question}</h3>
                                    <p className="text-sm text-muted-foreground leading-relaxed">{item.answer}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    <div className="flex flex-wrap gap-2 pt-2">
                        <Button asChild className="rounded-full font-bold">
                            <Link href="/explore">Browse stories</Link>
                        </Button>
                        <Button asChild variant="outline" className="rounded-full font-bold">
                            <Link href="/about">About Kostry</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
