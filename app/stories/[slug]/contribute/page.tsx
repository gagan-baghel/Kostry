'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { ArrowLeft, GitBranch, Send, FileText, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useDraft } from '@/hooks/use-draft';
import { PublishedShareDialog, type PublishedWork } from '@/components/stories/PublishedShareDialog';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    content: string;
    branchType: 'canonical' | 'fanfiction' | 'pending';
    isArchived?: boolean;
}

export default function ContributePage() {
    const router = useRouter();
    const params = useParams();
    const searchParams = useSearchParams();
    const { user, loading: authLoading } = useAuth();
    const storySlug = params.slug as string;
    const fromChapterId = searchParams.get('from');

    const [story, setStory] = useState<{ _id: string, title: string, slug?: string, author: string | { _id: string } } | null>(null);
    const [parentChapter, setParentChapter] = useState<Chapter | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [published, setPublished] = useState<PublishedWork | null>(null);
    const [error, setError] = useState('');
    const [submissionType, setSubmissionType] = useState<'merge' | 'fanfiction'>('merge');

    const [formData, setFormData] = useState({
        title: '',
        content: '',
    });
    const clearDraft = useDraft(
        user && fromChapterId ? `kostry:draft:${user._id}:continue:${storySlug}:${fromChapterId}` : null,
        formData,
        (draft) => setFormData((current) => ({ ...current, ...draft })),
    );

    // Determine if user is story author
    const isStoryAuthor = story?.author
        ? (typeof story.author === 'string' ? story.author === user?._id : story.author._id === user?._id)
        : false;

    // Determine submission mode based on parent chapter and user role
    const submissionMode: 'canonical' | 'fanfiction-only' | 'choice' =
        isStoryAuthor
            ? 'canonical'  // Story author always creates canonical
            : parentChapter?.branchType === 'fanfiction'
                ? 'fanfiction-only'  // Extending fan-fiction = fan-fiction only
                : 'choice';  // Non-author extending canonical = choice

    const isAuthorCanonical = isStoryAuthor && submissionType === 'merge';


    useEffect(() => {
        const init = async () => {
            if (storySlug) {
                if (!fromChapterId) {
                    setError('Open an episode and choose "Continue" to write what happens next.');
                }
                await Promise.all([fetchStory(), fromChapterId ? fetchParentChapter() : Promise.resolve()]);
            }
            setLoading(false);
        };
        init();
    }, [storySlug, fromChapterId]);

    // Auto-set submission type based on mode
    useEffect(() => {
        if (submissionMode === 'canonical') {
            setSubmissionType('merge');  // Story author creates canonical
        } else if (submissionMode === 'fanfiction-only') {
            setSubmissionType('fanfiction');  // Extending fan-fiction
        }
    }, [submissionMode]);

    const fetchStory = async () => {
        try {
            const response = await fetch(`/api/stories/${storySlug}`);
            if (response.ok) {
                const data = await response.json();
                setStory(data.story);
            } else {
                setError('Story not found');
            }
        } catch (error) {
            console.error('Failed to fetch story:', error);
            setError('Failed to load story details');
        }
    };

    const fetchParentChapter = async () => {
        try {
            // Scoped to the story: chapter slugs are only unique within one.
            const response = await fetch(
                `/api/chapters/${encodeURIComponent(fromChapterId!)}?story=${encodeURIComponent(storySlug)}`
            );
            if (response.ok) {
                const data = await response.json();
                setParentChapter(data.chapter);
            } else {
                setError('The episode you are continuing from could not be found.');
            }
        } catch (error) {
            console.error('Failed to fetch parent chapter:', error);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!user) {
            setError('You must be logged in to continue');
            return;
        }

        if (!story) {
            setError('Story details missing');
            return;
        }

        if (formData.content.length < 100) {
            setError('Episode content must be at least 100 characters');
            return;
        }

        // Every new episode continues an existing one; episode 1 is written
        // when the story is created.
        if (!parentChapter) {
            setError('Open an episode and choose "Continue" to write what happens next.');
            return;
        }
        if (parentChapter.branchType === 'pending') {
            setError('That episode is still waiting for review and cannot be continued yet.');
            return;
        }
        if (parentChapter?.isArchived) {
            setError('This episode is archived. New continuations are disabled.');
            return;
        }

        try {
            const params = new URLSearchParams({
                storyId: story._id,
                title: formData.title.trim(),
            });
            params.set('parentChapterId', parentChapter._id);

            const validationResponse = await fetch(`/api/chapters/validate-title?${params.toString()}`, {
                credentials: 'include',
            });

            if (!validationResponse.ok) {
                const errorData = await validationResponse.json();
                setError(errorData.error || 'Title already exists under this parent episode');
                return;
            }
        } catch {
            setError('Failed to validate episode title');
            return;
        }

        setSubmitting(true);
        setError('');

        try {
            if (submissionType === 'merge') {
                const response = await fetch('/api/chapters', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        storyId: story._id,
                        parentChapterId: parentChapter._id,
                        title: formData.title,
                        content: formData.content,
                        submitForMerge: true,
                    }),
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || 'Failed to submit pitch');
                }
                const data = await response.json();
                clearDraft();
                // The author's episode is published on the spot; a contributor's
                // pitch waits for review, and the Pitches page is where it shows.
                if (isStoryAuthor) {
                    setPublished({
                        kind: 'episode',
                        title: data.chapter.title,
                        path: `/stories/${storySlug}/chapters/${data.chapter.slug || data.chapter._id}`,
                    });
                } else {
                    router.push('/dashboard/merge-requests');
                }
            } else {
                const response = await fetch('/api/chapters', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        storyId: story._id,
                        parentChapterId: parentChapter._id,
                        title: formData.title,
                        content: formData.content,
                        branchType: 'fanfiction',
                    }),
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || 'Failed to publish episode');
                }
                const data = await response.json();
                clearDraft();
                setPublished({
                    kind: 'episode',
                    title: data.chapter.title,
                    path: `/stories/${storySlug}/chapters/${data.chapter.slug || data.chapter._id}`,
                });
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    // Right Sidebar Content
    const rightSidebar = (
        <div className="sticky top-20 p-4 space-y-6">
            {/* Submission Type Card - Conditional Display */}
            {parentChapter?.isArchived && (
                <div className="p-5 rounded-2xl border border-destructive/20 bg-destructive/5">
                    <h3 className="font-bold text-[15px] text-foreground mb-3">
                        Archived Episode
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                        This episode is archived. New continuations are disabled.
                    </p>
                </div>
            )}
            {submissionMode === 'canonical' ? (
                // Story Author: Show read-only "Mainline" message
                <div className="p-5 rounded-2xl border border-primary/20 bg-primary/5">
                    <h3 className="font-bold text-[15px] text-foreground mb-3 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        Submission Type
                    </h3>
                    <div className="p-4 rounded-xl bg-primary/10 border border-primary/30">
                        <div className="flex items-center gap-2 mb-2">
                            <Send className="h-4 w-4 text-primary" />
                            <h4 className="font-bold text-sm text-primary">Mainline</h4>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            As the story author, your episode will be published directly as mainline.
                        </p>
                    </div>
                </div>
            ) : submissionMode === 'fanfiction-only' ? (
                // Extending Fan-fiction: Show info message (no selector)
                <div className="p-5 rounded-2xl border border-purple-500/20 bg-purple-500/5">
                    <h3 className="font-bold text-[15px] text-foreground mb-3 flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-purple-400" />
                        Independent Timeline
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                        You&apos;re extending an alternate path. Your episode will be published as alternate.
                    </p>
                    <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/30">
                        <p className="text-xs text-muted-foreground italic">
                            Independent alternate paths cannot become mainline unless the story author extends this path.
                        </p>
                    </div>
                </div>
            ) : (
                // Non-author extending canonical: Show choice selector
                <div className="p-5 rounded-2xl border border-border bg-card">
                    <h3 className="font-bold text-[15px] text-foreground mb-4 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        Submission Type
                    </h3>
                    <div className="space-y-3">
                        {/* Merge Option */}
                        <div
                            onClick={() => setSubmissionType('merge')}
                            className={cn(
                                "cursor-pointer rounded-xl p-4 border transition-all duration-300 relative overflow-hidden group",
                                submissionType === 'merge'
                                    ? 'bg-primary/5 border-primary/40'
                                    : 'bg-card border-border hover:border-foreground/20'
                            )}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div className={cn(
                                    "p-2 rounded-lg",
                                    submissionType === 'merge' ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                                )}>
                                    <Send className="h-4 w-4" />
                                </div>
                                {submissionType === 'merge' && <CheckCircle2 className="h-4 w-4 text-primary" />}
                            </div>
                            <h4 className={cn(
                                "font-bold text-sm mb-1",
                                submissionType === 'merge' ? 'text-primary' : 'text-foreground'
                            )}>Pitch</h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Submit as a pitch. The story author decides whether to make it mainline.
                            </p>
                        </div>

                        {/* Fanfic Option */}
                        <div
                            onClick={() => setSubmissionType('fanfiction')}
                            className={cn(
                                "cursor-pointer rounded-xl p-4 border transition-all duration-300 relative overflow-hidden group",
                                submissionType === 'fanfiction'
                                    ? 'bg-purple-500/5 border-purple-500/40'
                                    : 'bg-card border-border hover:border-foreground/20'
                            )}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div className={cn(
                                    "p-2 rounded-lg",
                                    submissionType === 'fanfiction' ? "bg-purple-500/10 text-purple-400" : "bg-muted text-muted-foreground"
                                )}>
                                    <GitBranch className="h-4 w-4" />
                                </div>
                                {submissionType === 'fanfiction' && <CheckCircle2 className="h-4 w-4 text-purple-500" />}
                            </div>
                            <h4 className={cn(
                                "font-bold text-sm mb-1",
                                submissionType === 'fanfiction' ? 'text-purple-400' : 'text-foreground'
                            )}>Alternate</h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Publish immediately as your own alternate path.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Writing Tips Card */}
            <div className="p-5 rounded-2xl border border-border bg-card">
                <h3 className="font-bold text-[15px] text-foreground mb-4 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    Writing Tips
                </h3>
                <ul className="space-y-3 text-[14px] text-muted-foreground list-none ml-0">
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground shrink-0">•</span>
                        <span>Match the tone of previous episodes.</span>
                    </li>
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground shrink-0">•</span>
                        <span>Focus on character development.</span>
                    </li>
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground shrink-0">•</span>
                        <span>Keep the pacing consistent.</span>
                    </li>
                    <li className="flex gap-2 text-primary/80 font-medium italic">
                        <span>Leave room for future branching!</span>
                    </li>
                </ul>
            </div>

            <div className="text-[12px] text-muted-foreground px-4 text-center">
                © 2026 Kostry · Community Standards
            </div>
        </div>
    );

    if (authLoading || (loading && !story)) {
        return (
            <MainLayout>
                <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
                    <div className="h-10 w-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                    <p className="text-muted-foreground font-medium animate-pulse">Loading story environment...</p>
                </div>
            </MainLayout>
        );
    }

    if (!user) {
        return (
            <MainLayout>
                <div className="p-8 text-center space-y-4">
                    <h1 className="text-2xl font-bold text-foreground">Join the Story</h1>
                    <p className="text-muted-foreground max-w-md mx-auto">
                        You need to be logged in to create paths and continue stories.
                    </p>
                    <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold px-8 rounded-full" suppressHydrationWarning>
                        <Link href="/login">
                            Login to Continue
                        </Link>
                    </Button>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout rightSidebar={rightSidebar}>
            <PublishedShareDialog work={published} onDone={(path) => router.push(path)} />
            <div className="flex flex-col min-h-screen">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-4 py-2 gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-9 w-9"
                        onClick={() => router.push(`/stories/${storySlug}`)}
                        aria-label="Back to story"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-bold text-foreground leading-tight">Continue the Story</h1>
                        <p className="text-xs text-muted-foreground">Continue the narrative</p>
                    </div>
                </header>

                <div className="p-3 sm:p-4 space-y-4 sm:space-y-6">
                    {/* Parent Context */}
                    {parentChapter && (
                        <div className="p-4 rounded-xl border border-primary/20 bg-primary/5">
                            <div className="text-xs font-bold text-primary uppercase tracking-wider mb-2">
                                Continuing from Episode {parentChapter.chapterNumber}
                            </div>
                            <div className="font-serif text-muted-foreground italic text-sm line-clamp-3">
                                "{parentChapter.content.substring(0, 200)}..."
                            </div>
                        </div>
                    )}

                    {/* Submission Type Cards - Mobile Only */}
                    {submissionMode === 'canonical' ? (
                        // Story Author: Show read-only message
                        <div className="lg:hidden p-4 rounded-xl border border-primary/20 bg-primary/5">
                            <div className="flex items-center gap-2 mb-2">
                                <Send className="h-4 w-4 text-primary" />
                                <h4 className="font-bold text-sm text-primary">Mainline</h4>
                            </div>
                            <p className="text-xs text-muted-foreground">Your episode will be published as mainline.</p>
                        </div>
                    ) : submissionMode === 'fanfiction-only' ? (
                        // Extending Fan-fiction: Show info message
                        <div className="lg:hidden p-4 rounded-xl border border-purple-500/20 bg-purple-500/5">
                            <div className="flex items-center gap-2 mb-2">
                                <GitBranch className="h-4 w-4 text-purple-400" />
                                <h4 className="font-bold text-sm text-purple-400">Independent Timeline</h4>
                            </div>
                            <p className="text-xs text-muted-foreground">Your episode will be published as alternate.</p>
                        </div>
                    ) : (
                        // Non-author extending canonical: Show choice
                        <div className="lg:hidden space-y-3">
                            <Label className="text-[13px] font-bold text-muted-foreground ml-1">SUBMISSION TYPE</Label>
                            <div className="grid grid-cols-2 gap-3">
                                {/* Merge Option - Compact */}
                                <div
                                    onClick={() => setSubmissionType('merge')}
                                    className={cn(
                                        "cursor-pointer rounded-xl p-3 border transition-all duration-300",
                                        submissionType === 'merge'
                                            ? 'bg-primary/5 border-primary/40'
                                            : 'bg-card border-border'
                                    )}
                                >
                                    <div className="flex items-center gap-2 mb-1">
                                        <Send className={cn("h-4 w-4", submissionType === 'merge' ? "text-primary" : "text-muted-foreground")} />
                                        {submissionType === 'merge' && <CheckCircle2 className="h-3 w-3 text-primary ml-auto" />}
                                    </div>
                                    <h4 className={cn(
                                        "font-bold text-xs",
                                        submissionType === 'merge' ? 'text-primary' : 'text-foreground'
                                    )}>Pitch</h4>
                                </div>

                                {/* Fanfic Option - Compact */}
                                <div
                                    onClick={() => setSubmissionType('fanfiction')}
                                    className={cn(
                                        "cursor-pointer rounded-xl p-3 border transition-all duration-300",
                                        submissionType === 'fanfiction'
                                            ? 'bg-purple-500/5 border-purple-500/40'
                                            : 'bg-card border-border'
                                    )}
                                >
                                    <div className="flex items-center gap-2 mb-1">
                                        <GitBranch className={cn("h-4 w-4", submissionType === 'fanfiction' ? "text-purple-400" : "text-muted-foreground")} />
                                        {submissionType === 'fanfiction' && <CheckCircle2 className="h-3 w-3 text-purple-500 ml-auto" />}
                                    </div>
                                    <h4 className={cn(
                                        "font-bold text-xs",
                                        submissionType === 'fanfiction' ? 'text-purple-400' : 'text-foreground'
                                    )}>Alternate</h4>
                                </div>
                            </div>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
                        {/* Chapter Title */}
                        <div className="space-y-2">
                            <Label htmlFor="title" className="text-[13px] font-bold text-muted-foreground ml-1">EPISODE NAME</Label>
                            <Input
                                id="title"
                                placeholder="Enter a compelling title..."
                                value={formData.title}
                                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                required
                                autoFocus
                                className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 h-14 text-xl font-bold px-4 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20"
                            />
                        </div>

                        {/* Story Content */}
                        <div className="space-y-2">
                            <Label htmlFor="content" className="text-[13px] font-bold text-muted-foreground ml-1">EPISODE CONTENT</Label>
                            <div className="relative">
                                <Textarea
                                    id="content"
                                    placeholder="The story continues..."
                                    value={formData.content}
                                    onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                    required
                                    className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 min-h-[400px] px-6 py-6 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20 leading-relaxed font-serif text-lg tracking-wide"
                                />
                                <div className="absolute bottom-4 right-4 text-xs text-muted-foreground/40 font-mono">
                                    {formData.content.length} chars
                                </div>
                            </div>
                            <p className="text-[12px] text-muted-foreground/60 pl-1 italic">
                                Minimum 100 characters to publish.
                            </p>
                        </div>

                        {error && (
                            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-destructive text-sm font-medium">
                                {error}
                            </div>
                        )}

                        {/* Submit Button */}
                        <div className="flex flex-col items-end gap-3 pt-4">
                            <Button
                                type="submit"
                                disabled={submitting || formData.content.length < 100 || !!parentChapter?.isArchived}
                                className="h-12 px-10 bg-primary text-primary-foreground hover:bg-primary/90 font-black rounded-full gap-2 shadow-lg shadow-primary/10"
                            >
                                {submitting
                                    ? 'Processing...'
                                    : isAuthorCanonical
                                        ? 'Publish Mainline'
                                        : submissionType === 'merge'
                                            ? 'Submit for Review'
                                            : 'Publish Immediately'}
                                {!submitting && (
                                    isAuthorCanonical
                                        ? <FileText className="h-4 w-4" />
                                        : submissionType === 'merge'
                                            ? <Send className="h-4 w-4" />
                                            : <GitBranch className="h-4 w-4" />
                                )}
                            </Button>
                            <p className="text-xs text-muted-foreground text-right">
                                {isAuthorCanonical
                                    ? "Your episode will be published directly as mainline."
                                    : submissionType === 'merge'
                                        ? "Your episode will be sent to the author for approval."
                                        : "Your episode will be published instantly as an alternate path."}
                            </p>
                        </div>
                    </form>
                </div>
            </div>
        </MainLayout>
    );
}
