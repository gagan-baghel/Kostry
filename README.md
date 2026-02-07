KOSTRY ENGINEERING DOCUMENTATION
================================
Version: 2026-02-07
Owner: Kostry Engineering
Scope: Complete repository reverse-engineering and operational guide

--------------------------------------------------------------------------------
TABLE OF CONTENTS
--------------------------------------------------------------------------------
1. Product Overview
2. Architecture Summary
3. Runtime Data Flow
4. Directory Structure
5. Database Models and Indexes
6. Authentication and Authorization
7. API Surface and Behavior
8. Core Algorithms and Domain Rules
9. Frontend Architecture
10. State Management
11. Performance Optimizations
12. Security Posture and Risks
13. Technical Debt and Known Gaps
14. File-by-File Breakdown
15. Sequence Diagrams (ASCII)
16. Onboarding Guide

--------------------------------------------------------------------------------
1. PRODUCT OVERVIEW
--------------------------------------------------------------------------------
Kostry is a collaborative storytelling platform where each chapter is a node in a
branching graph. Readers can become authors and extend stories along canonical
or fan-fiction paths. Story owners retain canonical authority over their stories.

Primary user journeys:

1. Discover stories and chapters via home and explore surfaces.
2. Read chapters with branch navigation and lineage context.
3. Contribute new chapters either as merge requests or fan-fiction.
4. Review and accept or reject merge requests as a branch owner.
5. Follow other writers and receive notifications.

The product is implemented as a single Next.js app (UI + API) with MongoDB
persistence and Clerk authentication.

--------------------------------------------------------------------------------
2. ARCHITECTURE SUMMARY
--------------------------------------------------------------------------------
Frameworks and runtime:

1. Next.js App Router
2. React 19
3. TypeScript
4. MongoDB with Mongoose
5. Clerk for authentication
6. Tailwind CSS 4 and Radix UI

Architecture style:

1. Monolithic Next.js app combining UI and API routes.
2. API routes in `app/api` directly access Mongoose models.
3. Client state uses React Context + local state; no global store.
4. Small service layer for engagement updates.
5. In-memory LRU caching for trending and suggested users.

Key design decisions and tradeoffs:

1. API routes are tightly coupled to Mongoose models. This speeds development
   but reduces separation of concerns and testability.
2. Branch numbering is centrally managed in `lib/utils/branching.ts` using
   atomic counters on parent chapters. This prevents races but requires
   MongoDB transactions and careful indexing.
3. Read tracking is immediate and simple (no server-side dedupe). Client-side
   dedupe is only per session tab, which favors accurate counting but increases
   write load.

What breaks if removed:

1. Removing `lib/mongodb.ts` breaks all API routes and any server component
   that needs database access.
2. Removing `lib/utils/branching.ts` breaks chapter creation and merge workflows.
3. Removing `components/providers/AppProviders.tsx` breaks client auth state
   and follow context throughout the app.
4. Removing `lib/services/EngagementService.ts` breaks likes, bookmarks, and
   read counters.

--------------------------------------------------------------------------------
3. RUNTIME DATA FLOW
--------------------------------------------------------------------------------
3.1 Story Feed (Home/Explore)

1. Client requests `GET /api/stories` with filters.
2. API resolves author filters, builds query, executes `find` with `lean()` and
   `select()` and populates author.
3. If authenticated, engagement flags (likes, bookmarks) are batch-loaded via
   `EngagementService.getEngagementFlags`.
4. Client renders `StoryCard` list with engagement states and cursor pagination.

3.2 Story Detail

1. Server component `app/stories/[slug]/page.tsx` fetches story + chapters.
2. Chapters are grouped by base chapter number to show branches.
3. Story actions (like, bookmark, share) are handled by `StoryActionsClient`.

3.3 Chapter Reader

1. Server component `app/stories/[slug]/chapters/[chapterSlug]/page.tsx`
   fetches via `GET /api/chapters/:id`.
2. Response includes chapter, parent, story, and child branches.
3. Client `ChapterContentClient` binds engagement actions and read tracking.
4. Navigation sidebar and mobile sheet show canonical + fan branches.

3.4 Contribute Chapter

1. Client form posts to `POST /api/chapters`.
2. Story author creates canonical chapter directly.
3. Non-author:
   a. Submit merge request (`submitForMerge` true) -> pending.
   b. Otherwise create fan-fiction immediately.
4. Branch counters and numbering are assigned inside transactions.

--------------------------------------------------------------------------------
4. DIRECTORY STRUCTURE
--------------------------------------------------------------------------------
Top-level structure:

1. `app`           App Router pages and API routes
2. `components`    Reusable UI components and feature modules
3. `hooks`         Client hooks
4. `lib`           Models, services, utils, contexts
5. `public`        Static assets

Removed from repo:

1. `tests`         Removed
2. `scripts`       Removed

--------------------------------------------------------------------------------
5. DATABASE MODELS AND INDEXES
--------------------------------------------------------------------------------
All models live in `lib/models` and are Mongoose schemas.

5.1 Story

Fields:

1. `title`, `slug`, `description`, `genre`, `tags`, `coverImage`
2. `author` (User reference)
3. `status` (draft, published, archived)
4. `collaborationSettings` (allowContributions, requireApproval, allowedContributors)
5. `stats` (totalChapters, totalBranches, totalReads, totalLikes)

Indexes:

1. `slug` unique
2. `author + status`
3. `genre`
4. `status + createdAt`
5. Text index on `title + description`
6. Compound indexes for trending and filtered feeds

5.2 Chapter

Fields:

1. `story`, `author`, `branchOwner`, `parentChapter`
2. `title`, `titleNormalized`, `slug`, `content`
3. `chapterNumber`, `baseChapterNumber`, `branchId`
4. `branchType` (canonical, fanfiction, pending, rejected)
5. `isLocked`, `canonicalBranchCounter`, `fanfictionBranchCounter`
6. `rejectionMetadata` (rejectedAt, rejectedBy, reason)
7. `stats` (likes, reads, comments, continuations)

Indexes:

1. Unique: `(story, branchId)`
2. Unique: `(story, slug)`
3. Unique: `(story, parentChapter, titleNormalized)`
4. `(story, baseChapterNumber)`
5. `(story, chapterNumber)`
6. `(story, parentChapter)`
7. `(parentChapter)`
8. `(author)`
9. `(branchType)`
10. `(story, branchType, createdAt)`
11. `(story, baseChapterNumber, branchType)`

5.3 User

Fields:

1. `clerkUserId`, `username`, `email`, `displayName`
2. `role`, `bio`, `avatar`, `location`, `website`
3. `achievements`, `passwordChangedAt`

Indexes:

1. Unique: `clerkUserId`
2. Unique: `username`
3. Unique: `email`

5.4 MergeRequest

Fields:

1. `story`, `chapter`, `targetParent`, `submitter`
2. `status` (pending, accepted, rejected, self-published)
3. `reviewNotes`, `qualityScore`, `communityVotes`

Indexes:

1. `(story, status)`
2. `(submitter, status)`
3. `(targetParent)`
4. `(status, createdAt)`

5.5 Comment

Fields:

1. `targetType` (story, chapter, comment)
2. `targetId`, `author`, `content`, `parentComment`, `likes`

Indexes:

1. `(targetType, targetId, createdAt)`
2. `(author)`
3. `(parentComment)`
4. `(targetId, parentComment)`
5. `(targetId, createdAt)`

5.6 Like

Fields:

1. `user`, `targetType` (chapter, story), `target`
2. Legacy `chapter` field for backward compatibility

Indexes:

1. Unique `(user, targetType, target)`
2. `(target, targetType)`
3. Legacy `(user, chapter)` and `(chapter)`
4. `(target, createdAt)`
5. `(user, targetType, createdAt)`

5.7 Bookmark

Fields:

1. `user`, `targetType` (Chapter, Story), `target`

Indexes:

1. Unique `(user, targetType, target)`
2. `(user, targetType)`
3. `(target, targetType)`
4. `(target, createdAt)`
5. `(user, createdAt)`

5.8 Follow

Fields:

1. `follower`, `following`

Indexes:

1. Unique `(follower, following)`
2. `(following)`
3. `(follower)`
4. `(follower, createdAt)`
5. `(following, createdAt)`

5.9 Notification

Fields:

1. `user`, `type`, `title`, `message`, `read`
2. `metadata` with optional entity references

Indexes:

1. `(user, read, createdAt)`
2. `(createdAt)`
3. `(user, type, createdAt)`

5.10 RateLimit

Fields:

1. `key`, `count`, `resetAt`, `expiresAt`

Indexes:

1. Unique `key`
2. TTL index on `expiresAt`

--------------------------------------------------------------------------------
6. AUTHENTICATION AND AUTHORIZATION
--------------------------------------------------------------------------------
Authentication is handled by Clerk.

Server-side:

1. `proxy.ts` contains Clerk middleware (Next.js proxy convention).
2. `lib/middleware/auth.ts` wraps Clerk’s `auth()` to verify session.
3. `GET /api/auth/me` syncs missing users from Clerk and returns profile.

Client-side:

1. `AuthContext` uses Clerk hooks and `/api/auth/me` to hydrate user.
2. Login, signup, and password reset are Clerk-hosted flows.

Authorization model:

1. Only the story author can update or archive a story.
2. Only the branch owner can accept or reject merge requests.
3. Non-authors are constrained by `collaborationSettings`.
4. Pending chapters are visible only to submitter and story author.

--------------------------------------------------------------------------------
7. API SURFACE AND BEHAVIOR
--------------------------------------------------------------------------------
All routes are App Router API handlers in `app/api`.

7.1 Auth

1. `GET /api/auth/me` returns or creates the authenticated user profile
2. `PUT /api/auth/me` updates user profile fields

7.2 Stories

1. `GET /api/stories` list stories with filters, pagination, engagement flags
2. `POST /api/stories` create story + Chapter 1
3. `GET /api/stories/:id` get story by id or slug
4. `PUT /api/stories/:id` update story (author only)
5. `DELETE /api/stories/:id` archive if branches exist, else delete
6. `GET /api/stories/trending` top trending stories
7. `GET /api/stories/:id/chapters` list story chapters by view mode
8. `GET /api/stories/:id/universe` return chapters for universe explorer

7.3 Chapters

1. `POST /api/chapters` create chapter (canonical, pending, or fan-fiction)
2. `GET /api/chapters/:id` get chapter + child branches
3. `POST /api/chapters/:id/promote` promote fan-fiction to canonical (author)
4. `GET /api/chapters/recent` recent chapters feed, supports following filter
5. `GET /api/chapters/validate-title` uniqueness check under parent

7.4 Merge Requests

1. `GET /api/merge-requests` list merge requests (incoming or outgoing)
2. `POST /api/merge-requests/:id/accept` accept and canonicalize pending chapter
3. `POST /api/merge-requests/:id/reject` reject and publish as fan-fiction

7.5 Engagement

1. `POST /api/likes` toggle like for story or chapter
2. `DELETE /api/likes` remove like
3. `GET /api/likes/check` single-like status
4. `POST /api/bookmarks` toggle bookmark
5. `DELETE /api/bookmarks` remove bookmark
6. `GET /api/bookmarks` list bookmarks with pagination
7. `GET /api/bookmarks/check` single bookmark status

7.6 Comments

1. `GET /api/comments` fetch comments for story, chapter, or comment
2. `POST /api/comments` create comment (rate-limited)

7.7 Reads

1. `POST /api/reads` increment read counters (no server-side dedupe)

7.8 Users and Social

1. `GET /api/users/search` search by username or display name
2. `GET /api/users/suggested` suggested users (cached)
3. `GET /api/users/username-check` username availability and suggestions
4. `GET /api/users/:username` profile and stats
5. `POST /api/users/:username/follow` follow or unfollow
6. `GET /api/users/:username/followers` list followers
7. `GET /api/users/:username/following` list following
8. `GET /api/users/:username/contributions` all contributions
9. `GET /api/users/:username/published-works` published contributions

7.9 Notifications

1. `GET /api/notifications` list notifications with cursor
2. `DELETE /api/notifications` clear notifications

--------------------------------------------------------------------------------
8. CORE ALGORITHMS AND DOMAIN RULES
--------------------------------------------------------------------------------
8.1 Branch Numbering

Rules in `lib/utils/branching.ts`:

1. Canonical children increment `canonicalBranchCounter` on parent.
2. First canonical child continues timeline (no decimal suffix).
3. Subsequent canonical children use `.1`, `.2`, etc.
4. Fan-fiction children increment `fanfictionBranchCounter` and use letters
   (A, B, C, ... AA, AB, etc.).
5. Suffix preservation keeps branch lineage consistent across timelines.

8.2 Canonical Promotion

1. When story author extends a fan-fiction branch, the lineage is promoted to
   canonical while preserving original authorship.
2. Only the direct ancestor path is promoted; siblings remain unchanged.
3. Notifications are best-effort and non-blocking.

8.3 Merge Request Lifecycle

1. Pending chapters are created with temporary IDs and slugs.
2. Accepting a merge request assigns canonical numbering and updates slug.
3. Rejecting a merge request publishes as fan-fiction and records metadata.
4. Accept/reject now creates notifications for the submitter.

8.4 Read Tracking

1. Client dedupe is per session tab (`sessionStorage`).
2. Server increments reads on every request and also increments story reads
   on chapter reads. No server-side dedupe exists.

--------------------------------------------------------------------------------
9. FRONTEND ARCHITECTURE
--------------------------------------------------------------------------------
The frontend is organized around feature components with server components for
fetching and client components for interactivity.

Key patterns:

1. Server components fetch data via internal API routes.
2. Client components use `useAuth`, `useEngagement`, `useReadTracking`.
3. Mobile-first layout with `MainLayout` and `MobileBottomNav`.
4. Visual theming via CSS variables in `app/globals.css`.

Notable UI surfaces:

1. Home feed with For You and Following tabs
2. Explore with filters and people search
3. Story detail with grouped chapter list
4. Chapter reader with navigation and discussion
5. Merge request dashboard for reviewers
6. Profile page with stories, contributions, and published works

--------------------------------------------------------------------------------
10. STATE MANAGEMENT
--------------------------------------------------------------------------------
State is intentionally minimal and client-side.

1. `AuthContext` stores user and auth state.
2. `FollowContext` stores follow relationships with optimistic updates.
3. `useEngagement` provides optimistic likes/bookmarks and share behavior.
4. `useReadTracking` records read events with per-tab session dedupe.

No Redux/Zustand; most data derives from API responses.

--------------------------------------------------------------------------------
11. PERFORMANCE OPTIMIZATIONS
--------------------------------------------------------------------------------
Server-side:

1. Mongoose `lean()` and `select()` for reduced payloads.
2. Query batching for engagement flags.
3. Indexes on high-frequency query paths.
4. In-memory LRU caching for trending and suggested users.
5. Cursor pagination for feed-like endpoints.

Client-side:

1. React memoization for heavy list components.
2. IntersectionObserver for infinite scroll.
3. Content visibility optimizations in `app/globals.css`.

Build/runtime:

1. Webpack splitChunks configuration in `next.config.mjs`.
2. Experimental Next.js optimizations enabled.

--------------------------------------------------------------------------------
12. SECURITY POSTURE AND RISKS
--------------------------------------------------------------------------------
Current posture is acceptable for a prototype but has gaps.

Key risks:

1. No CSRF guard exists in the codebase. If session cookies are not
   SameSite-strict or cross-site is allowed, CSRF remains a risk.
2. Some API routes depend on Clerk auth but do not implement fine-grained
   authorization beyond owner checks.
3. `typescript.ignoreBuildErrors` in `next.config.mjs` can ship regressions.
4. Middleware is in `proxy.ts` (Next proxy convention). Ensure deployment
   respects this convention and that it is executed in production.

--------------------------------------------------------------------------------
13. TECHNICAL DEBT AND KNOWN GAPS
--------------------------------------------------------------------------------
Explicit list of gaps that impact correctness and scalability.

1. `lib/theme/spacing.ts` references missing token imports; it is unused but
   still a potential footgun if imported later.
2. `Chapter` schema interface does not include `stats.comments` while schema
   defines it.
3. `ChapterSchema.statics.getNextFanfictionBranchId` references legacy
   `independent` branchType (not in enum).
4. `Bookmark` uses capitalized target types `Story` and `Chapter` while `Like`
   uses lowercase; normalization exists but is error-prone.
5. Many pages are forced dynamic; public pages lose static rendering benefits.
6. Likes/bookmarks lack explicit rate limiting.
7. Notification system is best-effort and can silently fail without retry.

--------------------------------------------------------------------------------
14. FILE-BY-FILE BREAKDOWN
--------------------------------------------------------------------------------
Top-level

1. `README.md` This document
2. `package.json` Scripts and dependencies
3. `package-lock.json` Dependency lockfile
4. `next.config.mjs` Next.js configuration and optimizations
5. `tsconfig.json` TypeScript compiler config
6. `eslint.config.mjs` ESLint config
7. `postcss.config.mjs` PostCSS configuration
8. `next-env.d.ts` Next.js TypeScript types
9. `proxy.ts` Clerk middleware configuration

App Router

1. `app/layout.tsx` Root layout, providers, metadata
2. `app/globals.css` Tailwind theme and global styles
3. `app/page.tsx` Home page wrapper
4. `app/explore/page.tsx` Explore page with search and filters
5. `app/create/page.tsx` Story creation wizard
6. `app/bookmarks/page.tsx` Bookmarks list
7. `app/notifications/page.tsx` Notifications list
8. `app/login/page.tsx` Clerk login form
9. `app/signup/page.tsx` Clerk signup flow
10. `app/forgot-password/page.tsx` Clerk password reset flow
11. `app/profile/[username]/page.tsx` User profile page
12. `app/settings/profile/page.tsx` Profile settings page
13. `app/dashboard/merge-requests/page.tsx` Merge request dashboard
14. `app/stories/[slug]/page.tsx` Story detail page
15. `app/stories/[slug]/chapters/[chapterSlug]/page.tsx` Chapter reader
16. `app/stories/[slug]/contribute/page.tsx` Chapter contribution form
17. `app/stories/[slug]/universe/page.tsx` Universe tree explorer
18. `app/privacy/page.tsx` Privacy policy
19. `app/terms/page.tsx` Terms of service
20. `app/cookies/page.tsx` Cookie policy
21. `app/sso-callback/page.tsx` Clerk OAuth callback
22. `app/robots.ts` Robots.txt
23. `app/sitemap.ts` Dynamic sitemap

API Routes

1. `app/api/auth/me/route.ts` User sync and profile update
2. `app/api/stories/route.ts` Stories list and create
3. `app/api/stories/[id]/route.ts` Story read/update/delete
4. `app/api/stories/trending/route.ts` Trending stories
5. `app/api/stories/[id]/chapters/route.ts` Story chapter list
6. `app/api/stories/[id]/universe/route.ts` Story universe data
7. `app/api/chapters/route.ts` Chapter creation
8. `app/api/chapters/[id]/route.ts` Chapter read
9. `app/api/chapters/[id]/promote/route.ts` Promote fan-fiction
10. `app/api/chapters/recent/route.ts` Recent chapters feed
11. `app/api/chapters/validate-title/route.ts` Title uniqueness check
12. `app/api/merge-requests/route.ts` Merge request list
13. `app/api/merge-requests/[id]/accept/route.ts` Accept merge
14. `app/api/merge-requests/[id]/reject/route.ts` Reject merge
15. `app/api/comments/route.ts` Comments read/create
16. `app/api/likes/route.ts` Like toggle
17. `app/api/likes/check/route.ts` Like status
18. `app/api/bookmarks/route.ts` Bookmark toggle and list
19. `app/api/bookmarks/check/route.ts` Bookmark status
20. `app/api/reads/route.ts` Read tracking
21. `app/api/users/search/route.ts` User search
22. `app/api/users/suggested/route.ts` Suggested users
23. `app/api/users/username-check/route.ts` Username availability
24. `app/api/users/[username]/route.ts` Profile data
25. `app/api/users/[username]/follow/route.ts` Follow toggle
26. `app/api/users/[username]/followers/route.ts` Followers list
27. `app/api/users/[username]/following/route.ts` Following list
28. `app/api/users/[username]/contributions/route.ts` Contributions list
29. `app/api/users/[username]/published-works/route.ts` Published works list
30. `app/api/notifications/route.ts` Notifications list and clear

Components

1. `components/layout/MainLayout.tsx` Core layout with sidebars
2. `components/layout/SidebarLeft.tsx` Main navigation
3. `components/layout/SidebarRight.tsx` Trending and suggestions
4. `components/layout/MobileBottomNav.tsx` Mobile nav
5. `components/layout/MobileMenu.tsx` Mobile menu
6. `components/home/HomeContent.tsx` Home feed content
7. `components/home/HomeTabs.tsx` For You/Following tabs
8. `components/stories/StoryList.tsx` Story list with infinite scroll
9. `components/stories/StoryCard.tsx` Story card rendering
10. `components/stories/StoryActionsClient.tsx` Story engagement
11. `components/stories/ChapterContent.tsx` Chapter reader markup
12. `components/stories/ChapterContentClient.tsx` Chapter engagement
13. `components/stories/ChapterSidebar.tsx` Desktop navigation panel
14. `components/stories/ChapterSidebarClient.tsx` Sidebar wiring
15. `components/stories/ChapterActions.tsx` Like/comment/share buttons
16. `components/stories/ActionButton.tsx` Action button control
17. `components/stories/NavigationBottomSheet.tsx` Mobile navigation
18. `components/stories/NavigationFAB.tsx` Mobile nav trigger
19. `components/comments/CommentThread.tsx` Comments list and tree
20. `components/comments/CommentForm.tsx` Comment form
21. `components/comments/ThreadedComment.tsx` Threaded comment node
22. `components/explore/WhoToFollow.tsx` Suggestions widget
23. `components/profile/ContributionCard.tsx` Contribution list card
24. `components/profile/UserListModal.tsx` Followers/following modal
25. `components/providers/AppProviders.tsx` Provider composition
26. `components/ErrorBoundary.tsx` Error boundary
27. `components/skeletons/*` Loading skeletons
28. `components/ui/*` Radix UI wrappers and primitives

Hooks

1. `hooks/useEngagement.ts` Like/bookmark/share
2. `hooks/useReadTracking.ts` Read tracking
3. `hooks/useChapter.ts` Chapter loader
4. `hooks/use-debounce.ts` Debounced value hook

Lib

1. `lib/mongodb.ts` Database connection
2. `lib/models/*` Mongoose schemas
3. `lib/services/EngagementService.ts` Stats and engagement
4. `lib/utils/branching.ts` Branch numbering and promotion
5. `lib/utils/slugify.ts` Slug utility
6. `lib/utils/normalize-title.ts` Title normalization
7. `lib/utils/unicode.ts` Unicode normalization
8. `lib/middleware/auth.ts` Clerk auth helper
9. `lib/cache.ts` LRU caches
10. `lib/rate-limit.ts` Rate limiting
11. `lib/api/validation.ts` Input validation helpers
12. `lib/api/handle-api-error.ts` API error normalization
13. `lib/contexts/AuthContext.tsx` Auth state
14. `lib/contexts/FollowContext.tsx` Follow state
15. `lib/site.ts` Site URL helpers
16. `lib/types/*` Shared client types
17. `lib/theme/branding.ts` Branding tokens
18. `lib/theme/spacing.ts` Spacing tokens

Public Assets

1. `public/icon.svg` Primary icon
2. `public/icon-dark-32x32.png` Dark icon
3. `public/icon-light-32x32.png` Light icon
4. `public/apple-icon.png` Apple icon

--------------------------------------------------------------------------------
15. SEQUENCE DIAGRAMS (ASCII)
--------------------------------------------------------------------------------
15.1 Create Story

User -> UI: Fill story form + Chapter 1
UI -> API POST /api/stories: title, description, chapter data
API -> DB: Create Story
API -> DB: Create Chapter 1
API -> UI: Story response
UI -> Router: Navigate to /stories/:slug

15.2 Submit Merge Request

User -> UI: Write chapter and submit for merge
UI -> API POST /api/chapters: submitForMerge=true
API -> DB: Create pending Chapter
API -> DB: Create MergeRequest
API -> UI: Merge request response

15.3 Accept Merge Request

Author -> UI: Accept
UI -> API POST /api/merge-requests/:id/accept
API -> DB: Transaction
DB -> API: Increment canonical branch counter
DB -> API: Update chapter to canonical, set slug
DB -> API: Update story stats and parent chapter
API -> DB: Create notification for submitter (non-blocking)
API -> UI: Success

15.4 Reject Merge Request

Author -> UI: Reject
UI -> API POST /api/merge-requests/:id/reject
API -> DB: Transaction
DB -> API: Increment fan-fiction branch counter
DB -> API: Update chapter to rejected + metadata
DB -> API: Update story stats and parent chapter
API -> DB: Create notification for submitter (non-blocking)
API -> UI: Success

15.5 Read Tracking

Reader -> UI: Open chapter
UI -> API POST /api/reads
API -> DB: Increment chapter stats
API -> DB: Increment story stats
API -> UI: Acknowledge

--------------------------------------------------------------------------------
16. ONBOARDING GUIDE
--------------------------------------------------------------------------------
16.1 Prerequisites

1. Node.js 18+
2. MongoDB (Atlas or local)
3. Clerk account with app credentials

16.2 Environment Variables

1. `MONGODB_URI` required
2. `CLERK_SECRET_KEY` required
3. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` required
4. `NEXT_PUBLIC_SITE_URL` optional (sitemap and metadata)

16.3 Install and Run

1. `npm install`
2. `npm run dev`
3. Open `http://localhost:3000`

16.4 Operational Notes

1. In-memory caches for trending and suggested users are per-process and should
   be replaced with Redis for multi-instance deployments.
2. Ensure Clerk domains and redirect URLs match your environment.
3. Remove `typescript.ignoreBuildErrors` for production quality.

--------------------------------------------------------------------------------
END OF DOCUMENT
--------------------------------------------------------------------------------
