'use client';

import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CommentThread } from '@/components/comments/CommentThread';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

interface ChapterContentProps {
    chapter: any;
    fontSize: string;
    storySlug: string;
}

export function ChapterContent({ chapter, fontSize, storySlug }: ChapterContentProps) {
    if (!chapter) return null;

    return (
        <div className="pb-32 px-4 md:px-0">
            <header className="mb-12 text-center md:text-left pt-6">
                {/* Back Button matching existing style */}
                <Link href={`/stories/${storySlug}`}>
                    <Button variant="ghost" className="mb-6 pl-0 hover:bg-transparent hover:text-amber-500 transition-colors">
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Story
                    </Button>
                </Link>

                <div className="flex items-center gap-3 justify-center md:justify-start mb-6 text-xs font-bold tracking-wider uppercase">
                    <Badge variant="outline" className="border-white/10 text-white/60 bg-white/5 hover:bg-white/10 px-3 py-1">
                        Chapter {chapter.chapterNumber}
                    </Badge>
                    {chapter.branchType === 'fanfiction' && (
                        <Badge variant="outline" className="border-purple-500/30 text-purple-400 bg-purple-500/5 px-3 py-1">
                            Fan Fiction
                        </Badge>
                    )}
                    <span className="text-white/20">•</span>
                    <span className="text-white/40">
                        {new Date(chapter.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                    </span>
                </div>

                <h1 className="text-4xl md:text-5xl lg:text-5xl font-serif font-bold text-white leading-tight mb-8">
                    {chapter.title}
                </h1>

                <div className="flex items-center gap-4 justify-center md:justify-start">
                    <Avatar className="h-10 w-10 border border-white/10">
                        <AvatarImage src={chapter.author.avatar} />
                        <AvatarFallback className="bg-white/10 text-white/60">
                            {chapter.author.displayName?.[0]}
                        </AvatarFallback>
                    </Avatar>
                    <div className="text-left">
                        <div className="text-sm font-bold text-white/90">
                            {chapter.author.displayName}
                        </div>
                        <div className="text-xs text-white/40">
                            @{chapter.author.username}
                        </div>
                    </div>
                </div>
            </header>

            <div className="relative">
                {/* Reading Content */}
                <article className={`
                    prose prose-invert max-w-none 
                    ${fontSize} leading-relaxed
                    prose-headings:font-serif prose-headings:font-normal prose-headings:text-white/90
                    prose-p:text-white/80 prose-p:font-light
                    prose-strong:text-white/90 prose-strong:font-medium
                    prose-blockquote:border-l-amber-500/50 prose-blockquote:bg-white/[0.02] prose-blockquote:py-2 prose-blockquote:pl-6
                `}>
                    {chapter.content.split('\n').map((paragraph: string, idx: number) => (
                        paragraph.trim() ? <p key={idx}>{paragraph}</p> : <br key={idx} />
                    ))}
                </article>

                {/* Divider */}
                <div className="my-16 flex items-center gap-4">
                    <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent w-full"></div>
                    <div className="text-white/20">§</div>
                    <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent w-full"></div>
                </div>

                {/* Comments Section */}
                <div id="comments" className="mt-12">
                    <h3 className="text-xl font-serif text-white/90 mb-6">Discussion</h3>
                    <CommentThread targetType="chapter" targetId={chapter._id} />
                </div>
            </div>
        </div>
    );
}
