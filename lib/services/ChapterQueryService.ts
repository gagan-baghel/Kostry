import { unstable_cache } from 'next/cache';
import connectDB from '@/lib/mongodb';
import Chapter from '@/lib/models/Chapter';
import Story from '@/lib/models/Story';
// Registers the User schema so .populate('author') works in this module.
import '@/lib/models/User';
import { sanitizePublicAuthor } from '@/lib/utils/anonymization';
import { chapterTag, universeTag } from '@/lib/cache-tags';

/**
 * Public, anonymous read path for the chapter page and the branch map.
 *
 * The chapter page previously fetched its own API over HTTP with
 * `cache: 'no-store'`, on a `force-dynamic` route. That made the single
 * highest-volume URL class in the product also the most expensive one to
 * serve: two serverless invocations, an internal network hop, and several
 * populated queries per view — repeated identically for every anonymous reader
 * of the same immutable text. `/stories/[slug]` was already migrated off that
 * pattern; this is the same treatment for chapters.
 *
 * These functions answer ONLY the anonymous case. Drafts, pending
 * contributions and archived chapters return null so the caller can fall back
 * to the authenticated path, which is the only one that needs a session.
 */

const PUBLIC_AUTHOR_SELECT = 'username displayName avatar moderation role visibility';
const REVALIDATE_SECONDS = 3600;

function toPlain<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
}

/**
 * Walks up the parent chain. An archived ancestor hides its whole subtree, so
 * this must be checked before serving any descendant publicly.
 */
async function hasArchivedAncestorLean(chapterId: any): Promise<boolean> {
    let currentId: any = chapterId;
    let hops = 0;
    // The tree is shallow in practice; the bound just guarantees termination if
    // a cycle were ever written.
    while (currentId && hops < 200) {
        const node: any = await Chapter.findById(currentId).select('isArchived parentChapter').lean();
        if (!node) return false;
        if (node.isArchived) return true;
        currentId = node.parentChapter || null;
        hops += 1;
    }
    return false;
}

async function loadPublicChapter(storySlug: string, chapterSlug: string) {
    await connectDB();
    const { isValidObjectId } = await import('mongoose');

    const storyQuery = isValidObjectId(storySlug)
        ? { $or: [{ _id: storySlug }, { slug: storySlug }] }
        : { slug: storySlug };

    const story: any = await Story.findOne(storyQuery as any)
        .select('_id title slug status genre author')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .lean();

    // Anonymous viewers only ever see published stories.
    if (!story || story.status !== 'published') return null;

    const chapterQuery: any = isValidObjectId(chapterSlug)
        ? { story: story._id, $or: [{ _id: chapterSlug }, { slug: chapterSlug }] }
        : { story: story._id, slug: chapterSlug };

    const chapter: any = await Chapter.findOne(chapterQuery)
        .select('story author parentChapter title slug content chapterNumber baseChapterNumber branchType stats createdAt updatedAt isArchived anonymization')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .populate('parentChapter', 'title slug chapterNumber')
        .lean();

    if (!chapter) return null;
    // Archived chapters and unapproved contributions are author-only.
    if (chapter.isArchived || chapter.branchType === 'pending') return null;
    if (await hasArchivedAncestorLean(chapter._id)) return null;

    const children: any[] = await Chapter.find({
        parentChapter: chapter._id,
        branchType: { $in: ['canonical', 'fanfiction'] },
        isArchived: { $ne: true },
    })
        .select('title slug chapterNumber baseChapterNumber branchType author createdAt anonymization')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .sort({ branchType: 1, branchId: 1 })
        .lean();

    // The delete control keys off this. Archived continuations count: they
    // block a delete just like visible ones. Pending submissions do not — the
    // delete rejects them instead.
    const hasChildren = !!(await Chapter.exists({
        parentChapter: chapter._id,
        branchType: { $in: ['canonical', 'fanfiction'] },
    }));

    return toPlain({
        chapter: {
            ...chapter,
            hasChildren,
            author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
            story: {
                _id: story._id,
                title: story.title,
                slug: story.slug,
                genre: story.genre,
                author: sanitizePublicAuthor(story.author),
            },
        },
        branches: children.map((child) => ({
            ...child,
            author: sanitizePublicAuthor(child.author, child.anonymization),
        })),
        storyId: String(story._id),
    });
}

async function loadPublicUniverse(storySlug: string) {
    await connectDB();
    const { isValidObjectId } = await import('mongoose');

    const storyQuery = isValidObjectId(storySlug)
        ? { $or: [{ _id: storySlug }, { slug: storySlug }] }
        : { slug: storySlug };

    const story: any = await Story.findOne(storyQuery as any)
        .select('_id title slug description status genre')
        .lean();

    if (!story || story.status !== 'published') return null;

    const chapters: any[] = await Chapter.find({
        story: story._id,
        isArchived: { $ne: true },
        branchType: { $in: ['canonical', 'fanfiction'] },
    })
        .select('title slug chapterNumber baseChapterNumber branchType author parentChapter createdAt anonymization')
        .populate('author', PUBLIC_AUTHOR_SELECT)
        .sort({ baseChapterNumber: 1, chapterNumber: 1, createdAt: 1 })
        .lean();

    return toPlain({
        story: { _id: story._id, title: story.title, slug: story.slug, description: story.description, genre: story.genre },
        chapters: chapters.map((chapter) => ({
            ...chapter,
            parentChapter: chapter.parentChapter ? String(chapter.parentChapter) : null,
            author: sanitizePublicAuthor(chapter.author, chapter.anonymization),
        })),
    });
}

/** Cached public chapter + its continuations, or null when not publicly visible. */
export function getPublicChapter(storySlug: string, chapterSlug: string) {
    return unstable_cache(
        () => loadPublicChapter(storySlug, chapterSlug),
        ['public-chapter', storySlug, chapterSlug],
        // The universe tag too: any write to the story (a new continuation,
        // an archive, a delete) changes some chapter's continuation list, and
        // the chapter tag alone only covers the chapter that was written.
        { revalidate: REVALIDATE_SECONDS, tags: [chapterTag(storySlug, chapterSlug), universeTag(storySlug)] }
    )();
}

/** Cached full branch topology for a story, or null when not publicly visible. */
export function getPublicUniverse(storySlug: string) {
    return unstable_cache(
        () => loadPublicUniverse(storySlug),
        ['public-universe', storySlug],
        { revalidate: REVALIDATE_SECONDS, tags: [universeTag(storySlug)] }
    )();
}
