'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { ChevronRight, Book, FileText, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GENRES } from '@/lib/genres';
import { useDraft } from '@/hooks/use-draft';
import { PublishedShareDialog, type PublishedWork } from '@/components/stories/PublishedShareDialog';
import { apiFetch, errorMessage } from '@/lib/client/api';
import { AuthSwitch } from '@/components/auth/AuthSwitch';
import { PageSkeleton } from '@/components/skeletons/PageSkeleton';

export default function CreateStoryPage() {
    const router = useRouter();
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [published, setPublished] = useState<PublishedWork | null>(null);
    const [error, setError] = useState('');
    const [step, setStep] = useState(1);

    const [formData, setFormData] = useState({
        title: '',
        description: '',
        genre: 'Fantasy',
        tags: '',
        chapterTitle: '',
        chapterContent: '',
    });
    const clearDraft = useDraft(user ? `kostry:draft:${user._id}:new-story` : null, formData, (draft) =>
        setFormData((current) => ({ ...current, ...draft })),
    );

    const handleNext = (e: React.FormEvent) => {
        e.preventDefault();
        window.scrollTo(0, 0);
        setStep(2);
    };

    const handleBack = () => {
        setStep(1);
    };

    const handleSubmit = async () => {
        if (!user) {
            setError('You must be logged in to create a story');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const { story } = await apiFetch<{ story: { title: string; slug: string } }>('/api/stories', {
                method: 'POST',
                json: {
                    title: formData.title,
                    description: formData.description,
                    genre: formData.genre,
                    tags: formData.tags
                        .split(',')
                        .map((tag) => tag.trim())
                        .filter(Boolean),
                    chapterTitle: formData.chapterTitle,
                    chapterContent: formData.chapterContent,
                },
            });
            clearDraft();
            setPublished({ kind: 'story', title: story.title, path: `/stories/${story.slug}` });
        } catch (err) {
            setError(errorMessage(err, 'Failed to create story'));
        } finally {
            setLoading(false);
        }
    };

    if (!user) {
        // Signed-in readers see a skeleton while the session check finishes, never the prompt.
        return (
            <MainLayout>
                <AuthSwitch
                    signedIn={<PageSkeleton />}
                    signedOut={
                        <>
                            <div className="p-8 text-center space-y-4">
                                <h1 className="text-2xl font-bold text-foreground">Please log in to create a story</h1>
                                <Button onClick={() => router.push('/')} variant="outline" className="border-border">
                                    Go Home
                                </Button>
                            </div>
                        </>
                    }
                />
            </MainLayout>
        );
    }

    const rightSidebar = (
        <div className="sticky top-20 p-4 space-y-6">
            <div className="p-5 rounded-2xl border border-border bg-card">
                <h3 className="font-bold text-[15px] text-foreground mb-4 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    Writing Guide
                </h3>
                <ul className="space-y-4 text-[14px] text-muted-foreground list-none ml-0">
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground">1.</span>
                        <span>Define your world and hook the reader with a catchy title and synopsis.</span>
                    </li>
                    <li className="flex gap-2">
                        <span className="font-bold text-foreground">2.</span>
                        <span>Write a strong opening episode that sets the tone for your universe.</span>
                    </li>
                    <li className="flex gap-2 text-primary/80 font-medium italic">
                        <span>Remember to leave room for branching!</span>
                    </li>
                </ul>
            </div>
            <div className="text-[12px] text-muted-foreground px-4 text-center">
                © 2026 Kostry · Community Standards
            </div>
        </div>
    );

    return (
        <MainLayout rightSidebar={rightSidebar}>
            <PublishedShareDialog work={published} onDone={(path) => router.push(path)} />
            <div className="flex flex-col min-h-screen">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-4 py-2 gap-8">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-9 w-9"
                        onClick={() => (step === 1 ? router.back() : handleBack())}
                        aria-label={step === 1 ? 'Go back' : 'Go to previous step'}
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-bold text-foreground leading-tight">Create New Story</h1>
                        <p className="text-xs text-muted-foreground">Step {step} of 2</p>
                    </div>
                </header>

                <div className="p-3 sm:p-4 space-y-3 sm:space-y-6">
                    {/* Stepper Progress Bar */}
                    <div className="h-1 w-full bg-border rounded-full overflow-hidden">
                        <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${(step / 2) * 100}%` }}
                        />
                    </div>

                    <div className="relative">
                        {/* Step 1: Story Details */}
                        {step === 1 && (
                            <form
                                onSubmit={handleNext}
                                className="space-y-4 sm:space-y-6 animate-in slide-in-from-left-4 fade-in duration-300"
                            >
                                <div className="space-y-3 sm:space-y-5">
                                    <div className="space-y-2">
                                        <Label
                                            htmlFor="title"
                                            className="text-[13px] font-bold text-muted-foreground ml-1"
                                        >
                                            STORY NAME
                                        </Label>
                                        <Input
                                            id="title"
                                            placeholder="The Chronicles of..."
                                            value={formData.title}
                                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                            required
                                            autoFocus
                                            className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 h-14 text-xl font-bold px-4 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label
                                            htmlFor="description"
                                            className="text-[13px] font-bold text-muted-foreground ml-1"
                                        >
                                            ABOUT
                                        </Label>
                                        <Textarea
                                            id="description"
                                            placeholder="What is your story about?"
                                            value={formData.description}
                                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                            required
                                            rows={4}
                                            className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 resize-none px-4 py-4 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20 leading-relaxed text-[15px]"
                                        />
                                    </div>

                                    <div className="space-y-3">
                                        <Label className="text-[13px] font-bold text-muted-foreground ml-1">
                                            GENRE
                                        </Label>
                                        <div className="flex flex-wrap gap-2">
                                            {GENRES.map((genre) => (
                                                <Button
                                                    key={genre}
                                                    type="button"
                                                    variant={formData.genre === genre ? 'default' : 'outline'}
                                                    size="sm"
                                                    onClick={() => setFormData({ ...formData, genre })}
                                                    className={cn(
                                                        'text-xs h-8 px-4 rounded-full transition-all duration-300',
                                                        formData.genre === genre
                                                            ? 'bg-primary text-primary-foreground border-transparent hover:bg-primary/90'
                                                            : 'bg-transparent border-border text-muted-foreground hover:text-foreground hover:border-foreground/20 hover:bg-card',
                                                    )}
                                                >
                                                    {genre}
                                                </Button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <Label
                                            htmlFor="tags"
                                            className="text-[13px] font-bold text-muted-foreground ml-1"
                                        >
                                            TAGS
                                        </Label>
                                        <Input
                                            id="tags"
                                            placeholder="magic, adventure, dragons..."
                                            value={formData.tags}
                                            onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                                            className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 h-10 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end pt-4">
                                    <Button
                                        type="submit"
                                        className="h-12 px-10 bg-primary text-primary-foreground hover:bg-primary/90 font-black rounded-full gap-2 shadow-lg shadow-primary/10"
                                    >
                                        Continue
                                        <ChevronRight className="h-5 w-5" />
                                    </Button>
                                </div>
                            </form>
                        )}

                        {/* Step 2: First Chapter */}
                        {step === 2 && (
                            <div className="space-y-4 sm:space-y-6 animate-in slide-in-from-right-4 fade-in duration-300">
                                <div className="space-y-3 sm:space-y-5">
                                    <div className="space-y-2">
                                        <Label
                                            htmlFor="chapterTitle"
                                            className="text-[13px] font-bold text-muted-foreground ml-1"
                                        >
                                            EPISODE NAME
                                        </Label>
                                        <Input
                                            id="chapterTitle"
                                            placeholder="The New Beginning"
                                            value={formData.chapterTitle}
                                            onChange={(e) => setFormData({ ...formData, chapterTitle: e.target.value })}
                                            required
                                            autoFocus
                                            className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 h-12 text-lg font-bold px-4 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label
                                            htmlFor="chapterContent"
                                            className="text-[13px] font-bold text-muted-foreground ml-1"
                                        >
                                            EPISODE CONTENT
                                        </Label>
                                        <div className="relative">
                                            <Textarea
                                                id="chapterContent"
                                                placeholder="Once upon a time..."
                                                value={formData.chapterContent}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, chapterContent: e.target.value })
                                                }
                                                required
                                                className="bg-transparent border-border text-foreground placeholder:text-muted-foreground/40 min-h-[400px] px-6 py-6 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/20 leading-relaxed font-serif text-lg tracking-wide"
                                            />
                                            <div className="absolute bottom-4 right-4 text-xs text-muted-foreground/40 font-mono">
                                                {formData.chapterContent.length} chars
                                            </div>
                                        </div>
                                        <p className="text-[12px] text-muted-foreground/60 pl-1 italic">
                                            Minimum 100 characters to publish.
                                        </p>
                                    </div>
                                </div>

                                {error && (
                                    <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-destructive text-sm font-medium">
                                        {error}
                                    </div>
                                )}

                                <div className="flex justify-end pt-4">
                                    <Button
                                        onClick={handleSubmit}
                                        disabled={loading || formData.chapterContent.length < 100}
                                        className="h-12 px-10 bg-primary text-primary-foreground hover:bg-primary/90 font-black rounded-full gap-2 shadow-lg shadow-primary/10"
                                    >
                                        {loading ? 'Publishing...' : 'Launch Universe'}
                                        {!loading && <Book className="h-5 w-5" />}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
