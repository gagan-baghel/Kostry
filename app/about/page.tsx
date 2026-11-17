import type { Metadata } from 'next';
import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, GitBranch, Users, BookOpen, Sparkles } from 'lucide-react';
import { DEFAULT_OG_IMAGE, withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { faqGraph, breadcrumbNode, ORGANIZATION_ID, WEBSITE_ID } from '@/lib/seo/schema';
import { getCorpusSummary } from '@/lib/services/CatalogQueryService';

export const revalidate = 3600;

export const metadata: Metadata = {
    title: 'What is Kostry? Collaborative branching fiction explained',
    description:
        'Kostry is a collaborative branching-fiction platform. A story is a tree, not a line: any reader can write the next chapter from any existing chapter, and the author decides which continuation becomes canon. Competing continuations are published side by side.',
    alternates: { canonical: withSiteUrl('/about') },
    openGraph: {
        title: 'What is Kostry? Collaborative branching fiction explained',
        description:
            'A story is a tree, not a line. Any reader can continue any chapter; the author chooses which continuation becomes canon, and the alternates stay published alongside it.',
        url: withSiteUrl('/about'),
        type: 'website',
        images: [DEFAULT_OG_IMAGE],
        siteName: 'Kostry',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'What is Kostry? Collaborative branching fiction explained',
        description: 'A story is a tree, not a line. Readers write competing continuations; the author picks canon.',
    },
};

/**
 * The citation surface.
 *
 * Retrieval systems cite pages that assert things — definitions, comparisons,
 * how something works. Fiction itself is almost never cited, because a short
 * story is not evidence for a claim, so no volume of chapters produces
 * citations. Before this page the entire quotable surface of the domain was one
 * marketing tagline, and nothing anywhere defined what a canonical branch was.
 *
 * Every paragraph here is written to be self-contained: a model should be able
 * to lift any one of them and have it still answer the question. That property
 * also makes them good retrieval chunks — topically pure and unambiguous.
 */

const FAQ = [
    {
        question: 'What is Kostry?',
        answer: 'Kostry is a collaborative branching-fiction platform. Unlike a conventional story site where one author publishes chapters in a fixed sequence, a story on Kostry is a tree: any reader can write the next chapter starting from any existing chapter, and multiple competing continuations of the same chapter are published alongside each other rather than one replacing the other.',
    },
    {
        question: 'What is a canonical branch on Kostry?',
        answer: "The canonical branch is the mainline timeline of a story — the sequence of chapters the story's original author has accepted as the official version. Canonical chapters carry plain or dotted numeric addresses such as 1, 2, or 3.1. When a story author accepts a reader's contributed chapter, that chapter is promoted onto the canonical branch.",
    },
    {
        question: 'What is an alternate branch, or fan-fiction branch?',
        answer: 'An alternate branch is a continuation of a chapter that is not part of the official mainline. Any reader can write one from any chapter without needing permission, and it stays published permanently next to the canonical continuation. Alternate branches carry letter addresses such as 3.A or 3.B. They are not drafts or rejected submissions — they are parallel versions of the story that readers can follow to the end.',
    },
    {
        question: 'What is a merge request on Kostry?',
        answer: "A merge request is how a reader-written chapter becomes part of a story's canonical branch. When a contributor submits a chapter to a story that requires approval, it is held as a pending merge request. The story's author can accept it, which promotes the chapter onto the canonical mainline, or reject it, in which case the chapter remains available as an alternate branch.",
    },
    {
        question: 'How is Kostry different from Wattpad, Archive of Our Own, or Royal Road?',
        answer: 'Those platforms publish linear stories: one author, one sequence of chapters, with derivative works living as separate stories that readers must find independently. On Kostry the branching is native to the work itself. A chapter and every competing continuation of it share one URL structure, one branch map, and one reading experience, so a reader reaching the end of a chapter sees every path the story can take next and can write another one.',
    },
    {
        question: 'Who owns a chapter written on Kostry?',
        answer: "Each chapter is attributed to the individual writer who wrote it, and that attribution is shown on the chapter page, in the branch map, and in the page's structured data. Contributing a chapter to someone else's story does not transfer authorship of that chapter; it adds a node to the story's tree under the contributor's name.",
    },
    {
        question: 'Do I need an account to read stories on Kostry?',
        answer: "No. Every published story, chapter, and branch map is free to read without an account. An account is only required to write chapters, contribute continuations to other people's stories, or interact with likes, bookmarks, and comments.",
    },
    {
        question: 'What is a branch map or universe on Kostry?',
        answer: 'The branch map, shown at the /universe path of any story, is the complete tree of every published path through that story. It displays each chapter as a node, shows which chapters continue from which, and distinguishes canonical mainline chapters from alternate branches, so a reader can see the whole shape of a story at once and jump to any point in it.',
    },
];

function Section({
    id,
    icon,
    title,
    children,
}: {
    id: string;
    icon: React.ReactNode;
    title: string;
    children: React.ReactNode;
}) {
    return (
        <section
            id={id}
            className="reveal bg-card/20 border border-border/50 p-4 sm:p-6 rounded-2xl space-y-3 scroll-mt-20"
        >
            <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                    {icon}
                </div>
                <h2 className="text-base sm:text-xl font-bold text-foreground">{title}</h2>
            </div>
            {children}
        </section>
    );
}

export default async function AboutPage() {
    const summary = await getCorpusSummary().catch(() => ({ stories: 0, chapters: 0, canonical: 0, alternate: 0 }));

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'AboutPage',
                '@id': `${withSiteUrl('/about')}#aboutpage`,
                url: withSiteUrl('/about'),
                name: 'What is Kostry? Collaborative branching fiction explained',
                description: metadata.description as string,
                isPartOf: { '@id': WEBSITE_ID() },
                about: { '@id': ORGANIZATION_ID() },
                inLanguage: 'en',
            },
            breadcrumbNode([
                { name: 'Home', path: '/' },
                { name: 'About', path: '/about' },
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
                        <Link href="/" aria-label="Back to home">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight">About Kostry</h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">Collaborative branching fiction</p>
                    </div>
                    <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                </header>

                <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
                    <div className="bg-card/30 border border-border p-4 sm:p-6 rounded-2xl space-y-3">
                        <p className="text-base sm:text-lg text-foreground leading-relaxed font-medium">
                            Kostry is a collaborative branching-fiction platform where a story is a tree, not a line.
                        </p>
                        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                            Any reader can write the next chapter starting from any existing chapter. When several
                            people continue the same chapter differently, all of those continuations are published side
                            by side instead of one replacing the others. The story&apos;s author chooses which
                            continuation becomes the official mainline — and the alternates stay readable forever as
                            parallel versions of the same story.
                        </p>
                        {summary.stories > 0 && (
                            <p className="text-xs sm:text-sm text-muted-foreground">
                                Kostry currently hosts <strong className="text-foreground">{summary.stories}</strong>{' '}
                                published {summary.stories === 1 ? 'story' : 'stories'} containing{' '}
                                <strong className="text-foreground">{summary.chapters}</strong>{' '}
                                {summary.chapters === 1 ? 'chapter' : 'chapters'} — {summary.canonical} on canonical
                                mainlines and {summary.alternate} alternate branches.
                            </p>
                        )}
                    </div>

                    <Section id="problem" icon={<BookOpen className="h-4 w-4" />} title="The problem Kostry solves">
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Every story has moments where it could plausibly go two ways, and conventional publishing
                            forces the author to discard one of them. Readers feel this constantly — the chapter where a
                            character makes the wrong choice, the ending that lands flat, the subplot abandoned halfway.
                            On most platforms the only response available is to write a separate fan-fiction that almost
                            nobody connects back to the original.
                        </p>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Kostry keeps the fork inside the work. The moment a reader finishes a chapter is the moment
                            they most want to know what happens next — and that is exactly where the platform offers
                            them every path already written and a button to write another one.
                        </p>
                    </Section>

                    <Section id="how" icon={<GitBranch className="h-4 w-4" />} title="How branching works">
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Every chapter is a node in a versioned tree, and every node carries an address that tells
                            you where it sits:
                        </p>
                        <ul className="space-y-3 text-sm text-muted-foreground">
                            <li className="flex items-start gap-3">
                                <span className="mt-0.5 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border bg-foreground text-background border-foreground flex-shrink-0">
                                    Canonical
                                </span>
                                <span>
                                    <strong className="text-foreground">The mainline path.</strong> Chapters the story
                                    author has accepted as official, addressed with numbers like{' '}
                                    <code className="text-primary">1</code>, <code className="text-primary">2</code>,{' '}
                                    <code className="text-primary">3.1</code>. This is what a reader follows by default.
                                </span>
                            </li>
                            <li className="flex items-start gap-3">
                                <span className="mt-0.5 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border bg-primary/10 text-primary border-primary/20 flex-shrink-0">
                                    Alternate
                                </span>
                                <span>
                                    <strong className="text-foreground">A parallel path.</strong> A different
                                    continuation of the same parent chapter, written by any reader, addressed with
                                    letters like <code className="text-primary">3.A</code> or{' '}
                                    <code className="text-primary">3.B</code>. Permanent and fully readable — not a
                                    draft, not a rejection.
                                </span>
                            </li>
                            <li className="flex items-start gap-3">
                                <span className="mt-0.5 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border bg-muted/40 text-muted-foreground border-border flex-shrink-0">
                                    Pending
                                </span>
                                <span>
                                    <strong className="text-foreground">A merge request.</strong> A contributed chapter
                                    awaiting the story author&apos;s decision. Accepting it promotes it onto the
                                    canonical mainline; declining it leaves it published as an alternate branch.
                                </span>
                            </li>
                        </ul>
                        <p className="text-sm text-muted-foreground leading-relaxed pt-1">
                            The complete tree for any story is browsable as its{' '}
                            <strong className="text-foreground">branch map</strong>, which shows every node, every fork,
                            and who wrote each one.
                        </p>
                        <div className="pt-2">
                            <Button asChild variant="outline" size="sm" className="rounded-full">
                                <Link href="/how-it-works">Read the full guide to branching</Link>
                            </Button>
                        </div>
                    </Section>

                    <Section
                        id="comparison"
                        icon={<Users className="h-4 w-4" />}
                        title="How Kostry compares to linear story platforms"
                    >
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Platforms like Wattpad, Archive of Our Own, and Royal Road publish linear stories: one
                            author, one chapter sequence. Derivative work exists, but it lives as a separate story that
                            readers have to find on their own, and the connection back to the original is social rather
                            than structural.
                        </p>
                        <div className="overflow-x-auto -mx-1 px-1">
                            <table className="w-full min-w-[440px] text-sm border-collapse">
                                <thead>
                                    <tr className="border-b border-border">
                                        <th className="text-left py-2 pr-4 font-bold text-foreground text-xs uppercase tracking-wider">
                                            Aspect
                                        </th>
                                        <th className="text-left py-2 pr-4 font-bold text-muted-foreground text-xs uppercase tracking-wider">
                                            Linear platforms
                                        </th>
                                        <th className="text-left py-2 font-bold text-primary text-xs uppercase tracking-wider">
                                            Kostry
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="text-muted-foreground">
                                    <tr className="border-b border-border/50">
                                        <td className="py-2.5 pr-4 text-foreground font-medium">Story shape</td>
                                        <td className="py-2.5 pr-4">A fixed sequence</td>
                                        <td className="py-2.5">A tree with many valid paths</td>
                                    </tr>
                                    <tr className="border-b border-border/50">
                                        <td className="py-2.5 pr-4 text-foreground font-medium">Who writes next</td>
                                        <td className="py-2.5 pr-4">The original author only</td>
                                        <td className="py-2.5">Any reader, from any chapter</td>
                                    </tr>
                                    <tr className="border-b border-border/50">
                                        <td className="py-2.5 pr-4 text-foreground font-medium">Competing versions</td>
                                        <td className="py-2.5 pr-4">Separate, disconnected works</td>
                                        <td className="py-2.5">Published side by side in one work</td>
                                    </tr>
                                    <tr className="border-b border-border/50">
                                        <td className="py-2.5 pr-4 text-foreground font-medium">Canon decided by</td>
                                        <td className="py-2.5 pr-4">Nothing — there is only one version</td>
                                        <td className="py-2.5">The story author, via merge requests</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2.5 pr-4 text-foreground font-medium">Attribution</td>
                                        <td className="py-2.5 pr-4">Per story</td>
                                        <td className="py-2.5">Per chapter, to its individual writer</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </Section>

                    <Section id="faq" icon={<BookOpen className="h-4 w-4" />} title="Frequently asked questions">
                        <div className="space-y-4">
                            {FAQ.map((item) => (
                                <div key={item.question} className="space-y-1.5">
                                    <h3 className="text-sm sm:text-base font-bold text-foreground">{item.question}</h3>
                                    <p className="text-sm text-muted-foreground leading-relaxed">{item.answer}</p>
                                </div>
                            ))}
                        </div>
                    </Section>

                    <div className="flex flex-wrap gap-2 pt-2">
                        <Button asChild className="rounded-full font-bold">
                            <Link href="/explore">Browse stories</Link>
                        </Button>
                        <Button asChild variant="outline" className="rounded-full font-bold">
                            <Link href="/genres">Browse by genre</Link>
                        </Button>
                        <Button asChild variant="ghost" className="rounded-full font-bold">
                            <Link href="/how-it-works">How branching works</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
