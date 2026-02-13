import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { BookOpen, GitBranch, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { getSiteUrl, withSiteUrl } from '@/lib/site';
import { StoryActionsClient } from '@/components/stories/StoryActionsClient';
import { headers } from 'next/headers';
import { cache } from 'react';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug: string;
    branchType: 'canonical' | 'fanfiction';
    isArchived?: boolean;
    author: {
        displayName: string;
        username?: string;
    };
    createdAt: string;
}

const getStoryData = cache(async (slug: string, baseUrl: string, cookie: string | null) => {
    try {
        const requestHeaders = cookie ? { cookie } : undefined;
        const [storyRes, chaptersRes] = await Promise.all([
            fetch(`${baseUrl}/api/stories/${slug}`, {
                cache: 'no-store',
                headers: requestHeaders,
            }),
            fetch(`${baseUrl}/api/stories/${slug}/chapters`, {
                cache: 'no-store',
                headers: requestHeaders,
            }),
        ]);

        if (!storyRes.ok) {
            return null;
        }
        const storyData = await storyRes.json();
        if (!storyData?.story) {
            return null;
        }

        let chaptersData = { chapters: [] as Chapter[] };
        let chaptersError = false;
        if (chaptersRes.ok) {
            chaptersData = await chaptersRes.json();
        } else {
            // Retry once to avoid transient empty states
            try {
                const retryRes = await fetch(`${baseUrl}/api/stories/${slug}/chapters`, {
                    cache: 'no-store',
                    headers: requestHeaders,
                });
                if (retryRes.ok) {
                    chaptersData = await retryRes.json();
                } else {
                    chaptersError = true;
                }
            } catch {
                chaptersError = true;
            }
        }

        return {
            story: storyData.story,
            chapters: chaptersData.chapters || [],
            chaptersError,
        };
    } catch (error) {
        console.error('getStoryData failed:', error);
        return null;
    }
});

async function getRequestContext() {
    const headerStore = await headers();
    const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
    const proto = headerStore.get('x-forwarded-proto') || 'http';
    const baseUrl = host ? `${proto}://${host}` : getSiteUrl();
    const cookie = headerStore.get('cookie');
    return { baseUrl, cookie };
}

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
        const { baseUrl, cookie } = await getRequestContext();
        const data = await getStoryData(slug, baseUrl, cookie);

        if (!data) {
            return {
                title: 'Story Not Found',
                description: 'This story could not be found.',
            };
        }

        const { story } = data;
        const description = buildDescription(story.description);
        const canonicalPath = `/stories/${story.slug || story._id}`;
        const canonical = withSiteUrl(canonicalPath);

        return {
            title: story.title,
            description,
            alternates: {
                canonical: canonicalPath,
            },
            openGraph: {
                title: story.title,
                description,
                url: canonical,
                type: 'book',
            },
            twitter: {
                card: 'summary_large_image',
                title: story.title,
                description,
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
        const mainChapterNum = chapter.chapterNumber.split('.')[0];
        if (!groups[mainChapterNum]) {
            groups[mainChapterNum] = [];
        }
        groups[mainChapterNum].push(chapter);
    });
    return groups;
}

export default async function StoryPage({
    params
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const { baseUrl, cookie } = await getRequestContext();
    const data = await getStoryData(slug, baseUrl, cookie);

    if (!data) {
        notFound();
    }

    const { story, chapters, chaptersError } = data;
    const groupedEpisodes = groupEpisodes(chapters);
    const canonicalPath = `/stories/${story.slug || story._id}`;
    const canonicalUrl = withSiteUrl(canonicalPath);

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CreativeWorkSeries',
        name: story.title,
        description: story.description,
        url: canonicalUrl,
        author: {
            '@type': 'Person',
            name: story.author?.displayName || story.author?.username || 'Author',
        },
        datePublished: story.createdAt,
        dateModified: story.updatedAt || story.createdAt,
    };

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-3">
                    {/* Back Button */}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        asChild
                    >
                        <Link href="/explore" aria-label="Back to Explore">
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Link>
                    </Button>
                </header>

                <div className="p-2 sm:p-4 space-y-3 sm:space-y-6">
                    <script
                        type="application/ld+json"
                        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
                    />
                    {/* Story Details Card */}
                    <div className="space-y-2 sm:space-y-4">
                        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[8px] sm:text-[10px] uppercase tracking-wider font-black">
                                {story.genre}
                            </span>
                            {(story.tags || []).slice(0, 3).map((tag: string) => (
                                <span key={tag} className="px-1.5 py-0.5 rounded-full bg-card border border-border text-muted-foreground text-[8px] sm:text-[10px] uppercase tracking-wider font-bold">
                                    #{tag}
                                </span>
                            ))}
                        </div>

                        <h1 className="text-xl sm:text-3xl font-black text-foreground tracking-tight leading-tight">
                            {story.title}
                        </h1>

                        <p className="text-xs sm:text-[17px] text-foreground/80 leading-relaxed font-sans font-light line-clamp-3 sm:line-clamp-none">
                            {story.description}
                        </p>

                        <div className="flex items-center justify-between py-2 sm:py-4 border-y border-border">
                            <Link
                                href={`/profile/${story.author?.username}`}
                                className="flex items-center gap-2 sm:gap-3 group min-w-0 flex-1"
                            >
                                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[10px] sm:text-xs font-black text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-all flex-shrink-0">
                                    {(story.author?.displayName || story.author?.username || 'A').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="text-foreground font-black text-xs sm:text-[15px] group-hover:underline truncate">{story.author?.displayName || story.author?.username || 'Unknown Author'}</div>
                                    <div className="text-[10px] sm:text-xs text-muted-foreground truncate">@{story.author?.username}</div>
                                </div>
                            </Link>

                            <StoryActionsClient
                                storyId={story._id}
                                title={story.title}
                                initialLikeCount={story.stats?.totalLikes || 0}
                            />
                        </div>

                        <div className="flex gap-4 sm:gap-6 text-xs sm:text-[14px]">
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <span className="font-black text-foreground">{story.stats.totalReads}</span>
                                <span className="text-muted-foreground tracking-tight">Reads</span>
                            </div>
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <span className="font-black text-foreground">{story.stats.totalLikes}</span>
                                <span className="text-muted-foreground tracking-tight">Likes</span>
                            </div>
                            <div className="flex gap-1 sm:gap-1.5 items-center">
                                <span className="font-black text-foreground">{story.stats.totalBranches}</span>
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
                                    <Link href={`/stories/${story.slug || story._id}/universe`}>
                                        <GitBranch className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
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
                                                    <div className="flex items-center gap-2 sm:gap-3">
                                                        <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-full border-2 border-primary/30 flex items-center justify-center transition-transform group-open:rotate-90">
                                                            <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                                                        </div>
                                                        <h3 className="text-sm sm:text-base font-black text-foreground">
                                                            Episode {mainChapterNum}
                                                        </h3>
                                                        <span className="text-[10px] sm:text-xs text-muted-foreground">
                                                            ({groupEpisodes.length} {groupEpisodes.length === 1 ? 'path' : 'paths'})
                                                        </span>
                                                    </div>
                                                </summary>
                                                <div className="space-y-2 sm:space-y-3 pt-2 sm:pt-3">
                                                    {groupEpisodes.map((chapter) => (
                                                        <Link key={chapter._id} href={`/stories/${story.slug || story._id}/chapters/${chapter.slug || chapter._id}`}>
                                                            <div className="group relative rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/50 transition-all duration-300 p-3 sm:p-5">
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
                                                                                {(chapter.author?.username && story.author?.username && chapter.author.username === story.author.username)
                                                                                    || chapter.author?.displayName === story.author?.displayName
                                                                                    ? 'Author'
                                                                                    : 'Contributed by'}
                                                                            </span>
                                                                            <span className="text-[10px] sm:text-xs text-foreground font-bold truncate">{chapter.author.displayName}</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:border-primary group-hover:text-primary transition-all flex-shrink-0">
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
                                                        <div className="group relative rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/50 transition-all duration-300 p-3 sm:p-5">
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
                                                                            {(chapter.author?.username && story.author?.username && chapter.author.username === story.author.username)
                                                                                || chapter.author?.displayName === story.author?.displayName
                                                                                ? 'Author'
                                                                                : 'Contributed by'}
                                                                        </span>
                                                                        <span className="text-[10px] sm:text-xs text-foreground font-bold truncate">{chapter.author.displayName}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:border-primary group-hover:text-primary transition-all flex-shrink-0">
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
                                <div className="flex flex-col items-center justify-center py-12 sm:py-20 border border-dashed border-border rounded-xl sm:rounded-2xl bg-card/10">
                                    <BookOpen className="h-8 w-8 sm:h-10 sm:w-10 text-muted-foreground/20 mb-3 sm:mb-4" />
                                    <p className="text-muted-foreground text-xs sm:text-[15px]">The first page is yet to be written.</p>
                                </div>
                            )}
                        </div>
                    </div>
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
