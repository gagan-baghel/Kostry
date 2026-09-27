import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { BookOpen, GitBranch } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { withSiteUrl } from '@/lib/site';
import { safeJsonLd } from '@/lib/utils/json-ld';
import { storyGraph } from '@/lib/seo/schema';
import { StoryActionsClient } from '@/components/stories/StoryActionsClient';
import { StoryOwnerMenu } from '@/components/stories/StoryOwnerMenu';
import { cache } from 'react';
import { StoryBackButton } from '@/components/stories/StoryBackButton';
import { RelatedStories } from '@/components/stories/RelatedStories';
import { CountUp, MarchingBorder } from '@/components/motion/BranchArt';
import { getPublicStory, getPublicStoryChapters } from '@/lib/services/StoryQueryService';
import { getPublicUniverse } from '@/lib/services/ChapterQueryService';

export const runtime = 'nodejs';
export const revalidate = 120;

// No paths are built ahead of time; each story is rendered on first visit and
// then served from cache (ISR) until `revalidate` or a write purges it. Without
// this the route rendered on every request, which also stopped <Link> from
// prefetching it — so every click waited on a full server render.
export async function generateStaticParams() {
    return [];
}

interface Chapter {
    _id: string;
    chapterNumber: string;
    baseChapterNumber: number;
    title: string;
    slug: string;
    branchType: 'canonical' | 'fanfiction';
    isArchived?: boolean;
    author: {
        _id?: string;
        displayName: string;
        username?: string | null;
    };
    createdAt: string;
}

const getStoryData = cache(async (slug: string) => {
    try {
        // Read directly from the data layer instead of an HTTP loopback to our
        // own API. Both reads are cached (unstable_cache, 120s) inside the
        // service, so this keeps the same cache behavior with one fewer
        // serverless invocation + network hop per render.
        const story = await getPublicStory(slug);
        if (!story) {
            return null;
        }

        let chapters: Chapter[] = [];
        let chaptersError = false;
        try {
            chapters = (await getPublicStoryChapters(story._id)) as Chapter[];
        } catch (error) {
            // A transient chapters failure must not blank the whole page; it
            // throws (so it isn't cached) and we render with an error notice.
            console.error('getPublicStoryChapters failed:', error);
            chaptersError = true;
        }

        // The visible episode list is canonical-only, by design. The structured
        // data must not be: a story's alternate branches are the one fact that
        // distinguishes it from a chapter list on any linear platform, and
        // describing the work without them understates it to every machine
        // reader. This is a second cached read (1h), not a second query per
        // request.
        let allChapters: Chapter[] = chapters;
        try {
            const universe = await getPublicUniverse(slug);
            if (universe?.chapters?.length) {
                allChapters = universe.chapters as unknown as Chapter[];
            }
        } catch (error) {
            // Falls back to the canonical list; the abstract is then merely
            // incomplete rather than absent.
            console.error('getPublicUniverse failed for story schema:', error);
        }

        return {
            story,
            chapters: chapters || [],
            allChapters,
            chaptersError,
        };
    } catch (error) {
        console.error('getStoryData failed:', error);
        return null;
    }
});

function buildDescription(text?: string) {
    if (!text) return 'Read this story on Kostry.';
    const normalized = text.replace(/\s+/g, ' ').trim();
    return normalized.length > 160 ? `${normalized.slice(0, 157)}...` : normalized;
}

export async function generateMetadata(
    { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
    try {
        const { slug } = await params;
        const data = await getStoryData(slug);

        if (!data) {
            return {
                title: 'Story Not Found',
                description: 'This story could not be found.',
            };
        }

        const { story, allChapters } = data;
        const canonicalPath = `/stories/${story.slug || story._id}`;
        const canonical = withSiteUrl(canonicalPath);

        // Lead with the shape of the story, not just its blurb. "12 chapters
        // and 4 reader-written alternate paths" is a retrievable description;
        // "a story" is not, and the fork count is the only fact here that no
        // linear story platform can produce.
        //
        // Counted from the branch data, NOT from `stats.totalBranches` — that
        // counter is incremented in lockstep with `totalChapters` on every
        // chapter write, so the two are always equal and it says nothing about
        // how often the story actually forks.
        const canonicalCount = allChapters.filter((chapter) => chapter.branchType === 'canonical').length;
        const alternateCount = allChapters.filter((chapter) => chapter.branchType === 'fanfiction').length;
        const genreWord = story.genre?.toLowerCase() || '';
        const shape = alternateCount > 0
            ? `A branching ${genreWord} story on Kostry: ${canonicalCount} chapters on the main path and ${alternateCount} alternate ${alternateCount === 1 ? 'path' : 'paths'} written by readers.`.replace(/\s+/g, ' ')
            : `A branching ${genreWord} story on Kostry with ${canonicalCount} ${canonicalCount === 1 ? 'chapter' : 'chapters'} that any reader can continue.`.replace(/\s+/g, ' ');
        const description = `${shape} ${buildDescription(story.description)}`.slice(0, 300);

        return {
            title: `${story.title} — branching ${story.genre?.toLowerCase() || 'story'} on Kostry`,
            description,
            keywords: [story.genre, ...(story.tags || []), 'branching story', 'collaborative fiction'].filter(Boolean) as string[],
            authors: story.author?.displayName ? [{ name: story.author.displayName }] : undefined,
            alternates: {
                // Absolute, matching the chapter page. A relative canonical here
                // rendered as href="/stories/..." in the served HTML.
                canonical,
            },
            openGraph: {
                title: story.title,
                description,
                url: canonical,
                type: 'book',
                siteName: 'Kostry',
            },
            twitter: {
                card: 'summary_large_image',
                title: story.title,
                description,
            },
            other: {
                'twitter:label1': 'Chapters',
                'twitter:data1': String(canonicalCount),
                'twitter:label2': 'Paths',
                'twitter:data2': String(alternateCount),
            },
        };
    } catch (error) {
        console.error('generateMetadata failed:', error);
        return {
            title: 'Story',
            description: 'Read stories on Kostry.',
        };
    }
}

function groupEpisodes(chapters: Chapter[]) {
    const groups: Record<string, Chapter[]> = {};
    chapters.forEach(chapter => {
        // The stored episode number, not a parse of the display string: "2.1"
        // is episode 2, and so is a promoted "2.A".
        const mainChapterNum = String(chapter.baseChapterNumber || chapter.chapterNumber.split('.')[0]);
        if (!groups[mainChapterNum]) {
            groups[mainChapterNum] = [];
        }
        groups[mainChapterNum].push(chapter);
    });
    return groups;
}

function isSameAuthor(left: { _id?: string; username?: string | null; displayName?: string } | undefined, right: { _id?: string; username?: string | null; displayName?: string } | undefined) {
    if (left?._id && right?._id) {
        return String(left._id) === String(right._id);
    }
    if (left?.username && right?.username) {
        return left.username === right.username;
    }
    return !!left?.displayName && left.displayName === right?.displayName;
}

export default async function StoryPage({
    params
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const data = await getStoryData(slug);

    if (!data) {
        notFound();
    }

    const { story, chapters, allChapters, chaptersError } = data;
    const groupedEpisodes = groupEpisodes(chapters);
    const storyAuthorName = story.author?.displayName || story.author?.username || 'Unknown Author';
    const storyAuthorUsername = typeof story.author?.username === 'string' && story.author.username.trim()
        ? story.author.username
        : null;

    // `CreativeWorkSeries` with no `@id` produced an isolated assertion: nothing
    // tied it to the chapter pages, to the author across their other work, or to
    // Kostry itself. `storyGraph` emits a `Book` with a stable `@id`, its
    // `hasPart` chapters, a resolvable author, and a breadcrumb trail.
    const jsonLd = storyGraph(story, allChapters);
    // Episode cards cascade in reading order, across the collapsible groups.
    let episodeIndex = 1;

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-3">
                    {/* Back Button */}
                    <StoryBackButton fallbackHref="/explore" ariaLabel="Go back" />
                </header>

                <div className="p-2 sm:p-4 space-y-3 sm:space-y-6">
                    <script
                        type="application/ld+json"
                        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
                    />
                    {/* Story Details Card */}
                    <div className="space-y-2 sm:space-y-4">
                        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
                            <span className="animate-pop px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[8px] sm:text-[10px] uppercase tracking-wider font-black">
                                {story.genre}
                            </span>
                            {(story.tags || []).slice(0, 3).map((tag: string, i: number) => (
                                <span key={tag} className="animate-pop px-1.5 py-0.5 rounded-full bg-card border border-border text-muted-foreground text-[8px] sm:text-[10px] uppercase tracking-wider font-bold" style={{ animationDelay: `${(i + 1) * 70}ms` }}>
                                    #{tag}
                                </span>
                            ))}
                        </div>

                        <h1 className="animate-rise [animation-delay:80ms] text-xl sm:text-3xl font-black text-foreground tracking-tight leading-tight">
                            {story.title}
                        </h1>

                        <p className="animate-rise [animation-delay:160ms] text-xs sm:text-[17px] text-foreground/80 leading-relaxed font-sans font-light line-clamp-3 sm:line-clamp-none">
                            {story.description}
                        </p>

                        <div className="flex items-center justify-between py-2 sm:py-4 border-y border-border">
                            {storyAuthorUsername ? (
                                <Link
                                    href={`/profile/${storyAuthorUsername}`}
                                    className="flex items-center gap-2 sm:gap-3 group min-w-0 flex-1"
                                >
                                    <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[10px] sm:text-xs font-black text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-all flex-shrink-0">
                                        {storyAuthorName.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-foreground font-black text-xs sm:text-[15px] group-hover:underline truncate">{storyAuthorName}</div>
                                        <div className="text-[10px] sm:text-xs text-muted-foreground truncate">@{storyAuthorUsername}</div>
                                    </div>
                                </Link>
                            ) : (
                                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                                    <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[10px] sm:text-xs font-black text-primary flex-shrink-0">
                                        {storyAuthorName.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-foreground font-black text-xs sm:text-[15px] truncate">{storyAuthorName}</div>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                                <StoryActionsClient
                                    storyId={story._id}
                                    title={story.title}
                                    initialLikeCount={story.stats?.totalLikes || 0}
                                />
                                <StoryOwnerMenu
                                    story={{
                                        _id: String(story._id),
                                        title: story.title,
                                        description: story.description,
                                        genre: story.genre,
                                        tags: story.tags,
                                        authorId: story.author?._id ? String(story.author._id) : undefined,
                                    }}
                                />
                            </div>
                        </div>

                        <div className="flex gap-4 sm:gap-6 text-xs sm:text-[14px]">
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <CountUp value={story.stats.totalReads} className="font-black text-foreground" />
                                <span className="text-muted-foreground tracking-tight">Reads</span>
                            </div>
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <CountUp value={story.stats.totalLikes} className="font-black text-foreground" />
                                <span className="text-muted-foreground tracking-tight">Likes</span>
                            </div>
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <CountUp value={story.stats.totalBranches} className="font-black text-foreground" />
                                <span className="text-muted-foreground tracking-tight">Paths</span>
                            </div>
                        </div>
                    </div>

                    {/* Episodes Section */}
                    <div className="space-y-2 sm:space-y-4 pt-2 sm:pt-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base sm:text-xl font-black text-foreground flex items-center gap-1.5 sm:gap-2">
                                <BookOpen className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                                Episodes
                            </h2>
                            <div className="flex gap-1 sm:gap-2">
                                <Button asChild variant="ghost" size="sm" className="text-primary hover:bg-primary/10 gap-1 sm:gap-1.5 font-bold h-7 sm:h-8 rounded-full px-2 sm:px-4 text-[10px] sm:text-xs">
                                    <Link href={`/stories/${story.slug || story._id}/universe`} className="group/universe">
                                        <GitBranch className="h-3 w-3 sm:h-3.5 sm:w-3.5 transition-[rotate,scale] duration-500 ease-spring group-hover/universe:rotate-12 group-hover/universe:scale-125" />
                                        <span className="hidden sm:inline">View Universe</span>
                                        <span className="sm:hidden">Universe</span>
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="space-y-4 sm:space-y-6">
                            {chaptersError && (
                                <div className="rounded-2xl border border-dashed border-border bg-card/20 p-4 sm:p-6 text-center">
                                    <p className="text-sm text-muted-foreground">
                                        We couldn’t load chapters right now. Please refresh to try again.
                                    </p>
                                </div>
                            )}
                            {Object.entries(groupedEpisodes).map(([mainChapterNum, groupEpisodes]) => {
                                const hasSubEpisodes = groupEpisodes.length > 1 || groupEpisodes[0].chapterNumber.includes('.');

                                return (
                                    <div key={mainChapterNum} className="space-y-2 sm:space-y-3">
                                        {hasSubEpisodes && (
                                            <details open className="group">
                                                <summary className="list-none w-full flex items-center justify-between p-3 sm:p-4 rounded-xl border border-border bg-card/50 hover:bg-card transition-all cursor-pointer">
                                                    <span className="flex items-center gap-2 sm:gap-3">
                                                        <span className="h-6 w-6 sm:h-7 sm:w-7 rounded-full border-2 border-primary/30 flex items-center justify-center transition-[rotate] duration-500 ease-spring group-open:rotate-90">
                                                            <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                                                        </span>
                                                        <span className="text-sm sm:text-base font-black text-foreground">
                                                            Episode {mainChapterNum}
                                                        </span>
                                                        <span className="text-[10px] sm:text-xs text-muted-foreground">
                                                            ({groupEpisodes.length} {groupEpisodes.length === 1 ? 'path' : 'paths'})
                                                        </span>
                                                    </span>
                                                </summary>
                                                <div className="space-y-2 sm:space-y-3 pt-2 sm:pt-3">
                                                    {groupEpisodes.map((chapter) => (
                                                        <Link key={chapter._id} href={`/stories/${story.slug || story._id}/chapters/${chapter.slug || chapter._id}`}>
                                                            <div className="stagger-item group relative rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/60 hover:border-primary/30 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_-12px_rgb(255_107_53/0.35)] transition-[background-color,border-color,translate,box-shadow] duration-500 ease-spring p-3 sm:p-5" style={{ '--i': episodeIndex++ } as React.CSSProperties}>
                                                                <div className="flex items-center justify-between gap-2 sm:gap-4">
                                                                    <div className="space-y-1 sm:space-y-2 flex-1 min-w-0">
                                                                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                                                            <span className={cn(
                                                                                "px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0",
                                                                                chapter.branchType === 'canonical'
                                                                                    ? "bg-foreground text-background border-foreground"
                                                                                    : "bg-primary/10 text-primary border-primary/20"
                                                                            )}>
                                                                                Ep. {chapter.chapterNumber}
                                                                            </span>
                                                                            {chapter.isArchived && (
                                                                                <span className="px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0 bg-muted/40 text-muted-foreground border-border">
                                                                                    Archived
                                                                                </span>
                                                                            )}
                                                                            <span className="text-[9px] sm:text-[11px] text-muted-foreground font-bold hidden sm:inline">
                                                                                {new Date(chapter.createdAt).toLocaleDateString()}
                                                                            </span>
                                                                        </div>
                                                                        <h3 className="text-sm sm:text-lg font-black text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                                                            {chapter.title}
                                                                        </h3>
                                                                        <div className="flex items-center gap-1 sm:gap-1.5">
                                                                            <span className="text-[10px] sm:text-xs text-muted-foreground">
                                                                                {isSameAuthor(chapter.author, story.author)
                                                                                    ? 'Author'
                                                                                    : 'Contributed by'}
                                                                            </span>
                                                                            <span className="text-[10px] sm:text-xs text-foreground font-bold truncate">{chapter.author.displayName}</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:border-primary group-hover:text-primary group-hover:bg-primary/10 group-hover:translate-x-0.5 transition-[color,border-color,background-color,translate] duration-500 ease-spring flex-shrink-0">
                                                                        <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4" />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </Link>
                                                    ))}
                                                </div>
                                            </details>
                                        )}
                                        {!hasSubEpisodes && (
                                            <div className="space-y-2 sm:space-y-3">
                                                {groupEpisodes.map((chapter) => (
                                                    <Link key={chapter._id} href={`/stories/${story.slug || story._id}/chapters/${chapter.slug || chapter._id}`}>
                                                        <div className="stagger-item group relative rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/60 hover:border-primary/30 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_-12px_rgb(255_107_53/0.35)] transition-[background-color,border-color,translate,box-shadow] duration-500 ease-spring p-3 sm:p-5" style={{ '--i': episodeIndex++ } as React.CSSProperties}>
                                                            <div className="flex items-center justify-between gap-2 sm:gap-4">
                                                                <div className="space-y-1 sm:space-y-2 flex-1 min-w-0">
                                                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                                                        <span className={cn(
                                                                            "px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0",
                                                                            chapter.branchType === 'canonical'
                                                                                ? "bg-foreground text-background border-foreground"
                                                                                : "bg-primary/10 text-primary border-primary/20"
                                                                        )}>
                                                                            Ep. {chapter.chapterNumber}
                                                                        </span>
                                                                        {chapter.isArchived && (
                                                                            <span className="px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-widest border flex-shrink-0 bg-muted/40 text-muted-foreground border-border">
                                                                                Archived
                                                                            </span>
                                                                        )}
                                                                        <span className="text-[9px] sm:text-[11px] text-muted-foreground font-bold hidden sm:inline">
                                                                            {new Date(chapter.createdAt).toLocaleDateString()}
                                                                        </span>
                                                                    </div>
                                                                    <h3 className="text-sm sm:text-lg font-black text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                                                        {chapter.title}
                                                                    </h3>
                                                                    <div className="flex items-center gap-1 sm:gap-1.5">
                                                                        <span className="text-[10px] sm:text-xs text-muted-foreground">
                                                                            {isSameAuthor(chapter.author, story.author)
                                                                                ? 'Author'
                                                                                : 'Contributed by'}
                                                                        </span>
                                                                        <span className="text-[10px] sm:text-xs text-foreground font-bold truncate">{chapter.author.displayName}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:border-primary group-hover:text-primary group-hover:bg-primary/10 group-hover:translate-x-0.5 transition-[color,border-color,background-color,translate] duration-500 ease-spring flex-shrink-0">
                                                                    <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4" />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {chapters.length === 0 && (
                                <div className="relative flex flex-col items-center justify-center py-12 sm:py-20 rounded-xl sm:rounded-2xl bg-card/10 text-border">
                                    <MarchingBorder />
                                    <BookOpen className="h-8 w-8 sm:h-10 sm:w-10 text-muted-foreground/20 mb-3 sm:mb-4 animate-pop" />
                                    <p className="text-muted-foreground text-xs sm:text-[15px]">The first page is yet to be written.</p>
                                </div>
                            )}
                        </div>
                    </div>

                    <RelatedStories storyId={story._id} />
                </div>
            </div>
        </MainLayout>
    );
}

function ChevronRight(props: any) {
    return (
        <svg
            {...props}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="m9 18 6-6-6-6" />
        </svg>
    );
}
