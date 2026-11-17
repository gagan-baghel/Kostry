// Constants and tiny helpers shared by every stage of the recommendation pipeline.

import { Types } from 'mongoose';

export const DAY_MS = 86_400_000;
export const STORY_FIELDS = 'title slug description genre tags stats createdAt updatedAt author collaborationSettings';
/** Author fields the public-visibility checks need. */
export { PUBLIC_AUTHOR_SELECT as AUTHOR_FIELDS } from '@/lib/utils/anonymization';
// `as const` keeps the enum literals Mongoose types the branchType filter against.
export const PUBLIC_BRANCHES = ['canonical', 'fanfiction'] as const;
export const FATIGUE_WINDOW_MS = 7 * DAY_MS;
export const MAX_FOLLOWING = 2000;
/** Pages per feed session; past this the pool is thin and the feed ends. */
export const MAX_FEED_PAGES = 10;
export const PUBLIC_POOL_SIZE = 120;

export type Source = 'network' | 'network_branch' | 'interest' | 'similar_readers' | 'popular' | 'fresh' | 'rising';


/** What the feed needs to know about the signed-in viewer (an `AuthUser` fits). */
export type FeedViewer = { _id: unknown; mutedAuthors?: unknown[] };

export const oid = (id: unknown) => new Types.ObjectId(String(id));
export const str = (id: unknown) => String(id);
