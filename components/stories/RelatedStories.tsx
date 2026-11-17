import Link from 'next/link';
import { Eye, GitBranch, Heart, Sparkles } from 'lucide-react';
import { getRelatedStories } from '@/lib/services/RecommendationService';
import { log } from '@/lib/log';

/**
 * "More like this" under a story: readers who liked this also liked…, backed
 * by shared genre and tags for stories too new to have co-readers.
 *
 * Rendered on the server so the links are in the HTML — every story page
 * becomes a path into the rest of the catalogue for readers and crawlers.
 * A failure hides the section instead of the page.
 */
export async function RelatedStories({ storyId }: { storyId: string }) {
    let stories: Awaited<ReturnType<typeof getRelatedStories>> = [];
    try {
        stories = await getRelatedStories(storyId);
    } catch (error) {
        log.error('stories.related_failed', { storyId, error });
        return null;
    }
    if (stories.length === 0) return null;

    return (
        <section className="space-y-2 sm:space-y-4 pt-4 sm:pt-8" aria-labelledby="related-stories-heading">
            <h2
                id="related-stories-heading"
                className="text-base sm:text-xl font-black text-foreground flex items-center gap-1.5 sm:gap-2"
            >
                <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                More stories like this
            </h2>
            <div className="grid gap-2 sm:gap-3 sm:grid-cols-2">
                {stories.map((story) => (
                    <Link
                        key={story._id}
                        href={`/stories/${story.slug || story._id}`}
                        className="group rounded-xl sm:rounded-2xl border border-border bg-card/30 hover:bg-card/50 transition-colors p-3 sm:p-4 space-y-1"
                    >
                        <p className="text-[10px] sm:text-xs text-muted-foreground uppercase tracking-wider font-semibold truncate">
                            {story.genre}
                            {story.author?.displayName ? ` · ${story.author.displayName}` : ''}
                        </p>
                        <h3 className="text-sm sm:text-base font-black text-foreground group-hover:text-primary transition-colors line-clamp-2">
                            {story.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">{story.description}</p>
                        <div className="flex items-center gap-3 pt-1 text-[10px] sm:text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                                <Heart className="h-3 w-3" />
                                {story.stats?.totalLikes || 0}
                            </span>
                            <span className="flex items-center gap-1">
                                <Eye className="h-3 w-3" />
                                {story.stats?.totalReads || 0}
                            </span>
                            <span className="flex items-center gap-1">
                                <GitBranch className="h-3 w-3" />
                                {story.stats?.totalChapters || 0}
                            </span>
                        </div>
                    </Link>
                ))}
            </div>
        </section>
    );
}
