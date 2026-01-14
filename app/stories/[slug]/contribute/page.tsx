'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/contexts/AuthContext';
import { ArrowLeft, GitBranch, Send, FileText, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    content: string;
    branchType: 'canonical' | 'fanfiction';
}

export default function ContributePage() {
    const router = useRouter();
    const params = useParams();
    const searchParams = useSearchParams();
    const { user, token } = useAuth();
    const storySlug = params.slug as string;
    const fromChapterId = searchParams.get('from');

    const [story, setStory] = useState<{ _id: string, title: string } | null>(null);
    const [parentChapter, setParentChapter] = useState<Chapter | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submissionType, setSubmissionType] = useState<'merge' | 'fanfiction'>('merge');

    const [formData, setFormData] = useState({
        title: '',
        content: '',
    });

    useEffect(() => {
        const init = async () => {
            await Promise.all([fetchStory(), fromChapterId ? fetchParentChapter() : Promise.resolve()]);
            setLoading(false);
        };
        init();
    }, [storySlug, fromChapterId]);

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
            const response = await fetch(`/api/chapters/${fromChapterId}`);
            if (response.ok) {
                const data = await response.json();
                setParentChapter(data.chapter);
            }
        } catch (error) {
            console.error('Failed to fetch parent chapter:', error);
        }
    };

    const calculateNextChapterNumber = () => {
        if (!parentChapter) return '2';
        const chapterNumStr = String(parentChapter.chapterNumber);
        const baseNumber = parseInt(chapterNumStr.split('.')[0]) + 1;
        return baseNumber.toString();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!token) {
            setError('You must be logged in to contribute');
            return;
        }

        if (!story) {
            setError('Story details missing');
            return;
        }

        if (formData.content.length < 100) {
            setError('Chapter content must be at least 100 characters');
            return;
        }

        if (fromChapterId && !parentChapter) {
            setError('Parent chapter details missing');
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
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        storyId: story._id,
                        parentChapterId: parentChapter?._id,
                        title: formData.title,
                        content: formData.content,
                        chapterNumber: calculateNextChapterNumber(),
                        submitForMerge: true,
                    }),
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || 'Failed to submit merge request');
                }
                router.push(`/stories/${story._id}?submitted=true`);
            } else {
                const response = await fetch('/api/chapters', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        storyId: story._id,
                        parentChapterId: parentChapter?._id,
                        title: formData.title,
                        content: formData.content,
                        chapterNumber: calculateNextChapterNumber(),
                        branchType: 'fanfiction',
                        status: 'published',
                    }),
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || 'Failed to publish chapter');
                }
                const data = await response.json();
                router.push(`/stories/${storySlug}/chapters/${data.chapter.slug || data.chapter._id}`);
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    if (!user) {
        return (
            <div className="min-h-screen bg-[#0a0a0f] text-white/80">
                <Navbar />
                <div className="container mx-auto px-4 py-32 text-center">
                    <h1 className="text-3xl font-serif font-bold mb-4 text-white">Join the Story</h1>
                    <p className="text-white/40 mb-8 max-w-md mx-auto">
                        You need to be logged in to create branches and contribute to stories.
                    </p>
                    <Link href="/login">
                        <Button className="bg-white text-black hover:bg-white/90 font-bold px-8 rounded-full">Login to Contribute</Button>
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0a0a0f] text-white/80 pb-20 selection:bg-amber-500/30">
            <Navbar />

            <div className="container mx-auto px-4 py-8 max-w-4xl">
                {/* Header Section */}
                <div className="mb-12">
                    <Link href={`/stories/${storySlug}`} className="inline-block mb-8">
                        <Button variant="ghost" className="text-white/40 hover:text-white hover:bg-transparent pl-0 gap-2 h-auto hover:no-underline group">
                            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                            <span className="text-xs uppercase tracking-widest font-bold">Back to Story</span>
                        </Button>
                    </Link>

                    <h1 className="text-4xl md:text-5xl font-serif font-bold text-white mb-4">
                        Write the Next Chapter
                    </h1>
                    <p className="text-white/40 text-lg font-light leading-relaxed">
                        Continue the narrative. Will your path become canon or forge a new legend?
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-12 items-start">

                    {/* Main Writing Column */}
                    <div className="space-y-12">

                        {/* Parent Context (Minimal) */}
                        {parentChapter && (
                            <div className="border-l border-white/10 pl-6 py-2 relative">
                                <div className="absolute top-0 -left-[1px] h-full w-[1px] bg-gradient-to-b from-amber-500/50 to-transparent"></div>
                                <div className="text-xs font-bold text-amber-500 uppercase tracking-wider mb-2">
                                    Continuing from Chapter {parentChapter.chapterNumber}
                                </div>
                                <div className="font-serif text-white/60 italic text-sm line-clamp-3">
                                    "{parentChapter.content.substring(0, 150)}..."
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-8">

                            {/* Inputs */}
                            <div className="space-y-6">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold uppercase tracking-wider text-white/40">Chapter Title</Label>
                                    <Input
                                        placeholder="Enter a compelling title..."
                                        value={formData.title}
                                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                        required
                                        className="bg-transparent border-b border-white/10 focus:border-white/40 rounded-none px-0 py-4 h-auto text-2xl font-serif placeholder:text-white/10 border-t-0 border-x-0 focus-visible:ring-0 focus:bg-transparent"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-xs font-bold uppercase tracking-wider text-white/40">Story Content</Label>
                                    <div className="relative">
                                        <Textarea
                                            placeholder="The story continues..."
                                            value={formData.content}
                                            onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                            required
                                            rows={20}
                                            className="bg-white/[0.02] border border-white/5 focus:border-white/10 rounded-xl p-6 font-serif text-lg leading-relaxed resize-none focus-visible:ring-0 placeholder:text-white/10 min-h-[400px]"
                                        />
                                        <div className="absolute bottom-4 right-4 text-xs text-white/20 pointer-events-none">
                                            {formData.content.length} chars
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {error && (
                                <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 p-4 rounded-lg">
                                    {error}
                                </div>
                            )}

                            {/* Actions */}
                            <div className="pt-4">
                                <Button
                                    type="submit"
                                    disabled={submitting || formData.content.length < 100}
                                    className="w-full bg-white text-black hover:bg-white/90 font-bold h-12 text-sm tracking-wide rounded-full transition-all"
                                >
                                    {submitting ? 'Processing...' : submissionType === 'merge' ? 'Submit for Review' : 'Publish Immediately'}
                                </Button>
                                <p className="text-center text-xs text-white/20 mt-4">
                                    {submissionType === 'merge'
                                        ? "Your chapter will be sent to the author for approval."
                                        : "Your chapter will be published instantly as an independent branch."}
                                </p>
                            </div>
                        </form>
                    </div>

                    {/* Sidebar Selection */}
                    <aside className="space-y-8 sticky top-32">
                        <div>
                            <Label className="text-xs font-bold uppercase tracking-wider text-white/40 mb-4 block">Submission Type</Label>
                            <div className="space-y-3">
                                {/* Merge Option */}
                                <div
                                    onClick={() => setSubmissionType('merge')}
                                    className={`
                                        cursor-pointer rounded-xl p-4 border transition-all duration-300 relative overflow-hidden group
                                        ${submissionType === 'merge'
                                            ? 'bg-amber-500/[0.03] border-amber-500/40'
                                            : 'bg-white/[0.02] border-white/5 hover:border-white/10'}
                                    `}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                                            <Send className="h-4 w-4" />
                                        </div>
                                        {submissionType === 'merge' && <CheckCircle2 className="h-4 w-4 text-amber-500" />}
                                    </div>
                                    <h3 className={`font-bold text-sm mb-1 ${submissionType === 'merge' ? 'text-amber-500' : 'text-white/80'}`}>Merge Request</h3>
                                    <p className="text-xs text-white/40 leading-relaxed">
                                        Submit to canon. The author decides if it becomes the official continuation.
                                    </p>
                                </div>

                                {/* Fanfic Option */}
                                <div
                                    onClick={() => setSubmissionType('fanfiction')}
                                    className={`
                                        cursor-pointer rounded-xl p-4 border transition-all duration-300 relative overflow-hidden group
                                        ${submissionType === 'fanfiction'
                                            ? 'bg-purple-500/[0.03] border-purple-500/40'
                                            : 'bg-white/[0.02] border-white/5 hover:border-white/10'}
                                    `}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                                            <GitBranch className="h-4 w-4" />
                                        </div>
                                        {submissionType === 'fanfiction' && <CheckCircle2 className="h-4 w-4 text-purple-500" />}
                                    </div>
                                    <h3 className={`font-bold text-sm mb-1 ${submissionType === 'fanfiction' ? 'text-purple-400' : 'text-white/80'}`}>Fan Fiction</h3>
                                    <p className="text-xs text-white/40 leading-relaxed">
                                        Publish immediately as your own divergent timeline.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Tips */}
                        <div className="border border-white/5 rounded-xl p-6 bg-white/[0.02]">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-white/40 mb-4">Writing Tips</h4>
                            <ul className="space-y-3 text-xs text-white/60 list-disc pl-4">
                                <li>Match the tone of previous chapters.</li>
                                <li>Focus on character development.</li>
                                <li>Keep the pacing consistent.</li>
                                <li>Proofread before submitting.</li>
                            </ul>
                        </div>
                    </aside>

                </div>
            </div>
        </div>
    );
}
