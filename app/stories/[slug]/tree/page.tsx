'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { GitBranch, BookOpen, ArrowLeft, ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    branchType: 'canonical' | 'fanfiction';
    author: {
        username: string;
        displayName: string;
    };
    parentChapter?: string;
    createdAt: string;
}

interface TreeNode extends Chapter {
    children: TreeNode[];
    level: number;
}

export default function StoryTreePage() {
    const params = useParams();
    const router = useRouter();
    const storySlug = params.slug as string;
    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

    useEffect(() => {
        fetchChapters();
    }, [storySlug]);

    const fetchChapters = async () => {
        try {
            const response = await fetch(`/api/stories/${storySlug}/chapters`);
            if (response.ok) {
                const data = await response.json();
                setChapters(data.chapters);
                // Expand all nodes by default
                const allIds = data.chapters.map((ch: Chapter) => ch._id);
                setExpandedNodes(new Set(allIds));
            }
        } catch (error) {
            console.error('Failed to fetch chapters:', error);
        } finally {
            setLoading(false);
        }
    };

    // Build hierarchical tree structure
    const treeData = useMemo(() => {
        const buildTree = (parentId: string | null | undefined, level: number = 0): TreeNode[] => {
            return chapters
                .filter(ch => (parentId ? ch.parentChapter === parentId : !ch.parentChapter))
                .map(ch => ({
                    ...ch,
                    children: buildTree(ch._id, level + 1),
                    level
                }))
                .sort((a, b) => {
                    // Sort canonical before fanfiction, then by creation date
                    if (a.branchType !== b.branchType) {
                        return a.branchType === 'canonical' ? -1 : 1;
                    }
                    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                });
        };
        return buildTree(null);
    }, [chapters]);

    const toggleNode = (nodeId: string) => {
        setExpandedNodes(prev => {
            const newSet = new Set(prev);
            if (newSet.has(nodeId)) {
                newSet.delete(nodeId);
            } else {
                newSet.add(nodeId);
            }
            return newSet;
        });
    };

    const expandAll = () => {
        const allIds = chapters.map(ch => ch._id);
        setExpandedNodes(new Set(allIds));
    };

    const collapseAll = () => {
        setExpandedNodes(new Set());
    };

    const renderNode = (node: TreeNode, isLast: boolean = false) => {
        const isExpanded = expandedNodes.has(node._id);
        const hasChildren = node.children.length > 0;

        return (
            <div key={node._id} className="relative">
                <div className={`relative pl-12 sm:pl-16 group ${node.level > 0 ? 'ml-4 sm:ml-8' : ''}`}>
                    {/* Connector Dot */}
                    <div className={`absolute left-[22px] sm:left-[30px] top-5 sm:top-6 h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full border-2 bg-background z-10 
                        ${node.branchType === 'canonical' ? 'border-primary' : 'border-purple-500'}`}
                    />

                    {/* Branch Line (if fanfic) */}
                    {node.branchType === 'fanfiction' && (
                        <div className="absolute left-[25px] sm:left-[33px] top-6 sm:top-7 w-6 sm:w-8 h-6 sm:h-8 border-l border-b border-dashed border-purple-500/30 rounded-bl-xl -z-0" />
                    )}

                    <div className={`
                        p-3 sm:p-4 rounded-xl border transition-all duration-300 relative
                        ${node.branchType === 'canonical'
                            ? 'bg-card/30 border-border hover:border-primary/30 hover:bg-card/50'
                            : 'bg-purple-500/[0.05] border-purple-500/20 hover:border-purple-500/30 hover:bg-purple-500/10'}
                    `}>
                        <div className="flex items-start justify-between gap-2 sm:gap-4">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5 sm:mb-2 flex-wrap">
                                    {/* Expand/Collapse Button */}
                                    {hasChildren && (
                                        <button
                                            onClick={(e) => {
                                                e.preventDefault();
                                                toggleNode(node._id);
                                            }}
                                            className="p-1 hover:bg-foreground/10 rounded transition-colors"
                                        >
                                            {isExpanded ? (
                                                <ChevronDown className="h-3 w-3 text-muted-foreground" />
                                            ) : (
                                                <ChevronRight className="h-3 w-3 text-muted-foreground" />
                                            )}
                                        </button>
                                    )}
                                    <span className={`px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] uppercase tracking-wider font-bold border 
                                        ${node.branchType === 'canonical'
                                            ? 'bg-primary/10 text-primary border-primary/20'
                                            : 'bg-purple-500/10 text-purple-400 border-purple-500/20'}`}>
                                        Ch {node.chapterNumber}
                                    </span>
                                    {hasChildren && (
                                        <span className="text-[9px] sm:text-[10px] text-muted-foreground">
                                            {node.children.length} {node.children.length === 1 ? 'branch' : 'branches'}
                                        </span>
                                    )}
                                </div>
                                <Link href={`/stories/${storySlug}/chapters/${node.slug || node._id}`}>
                                    <h3 className="font-medium text-sm sm:text-base text-foreground hover:text-primary transition-colors truncate">
                                        {node.title}
                                    </h3>
                                </Link>
                                <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">
                                    by {node.author?.displayName || 'Unknown'}
                                </p>
                            </div>
                            <Link href={`/stories/${storySlug}/chapters/${node.slug || node._id}`}>
                                <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity rounded-full">
                                    <BookOpen className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Render children if expanded */}
                {hasChildren && isExpanded && (
                    <div className="mt-3 sm:mt-4 space-y-3 sm:space-y-4">
                        {node.children.map((child, idx) =>
                            renderNode(child, idx === node.children.length - 1)
                        )}
                    </div>
                )}
            </div>
        );
    };

    if (loading) {
        return (
            <MainLayout>
                <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                    <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="rounded-full h-8 w-8 sm:h-9 sm:w-9"
                            onClick={() => router.back()}
                        >
                            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Button>
                        <div className="flex-1">
                            <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight flex items-center gap-2">
                                <GitBranch className="h-4 w-4 text-primary" />
                                Branching Tree
                            </h1>
                            <p className="text-[10px] sm:text-xs text-muted-foreground">Loading...</p>
                        </div>
                    </header>
                    <div className="flex-1 flex items-center justify-center">
                        <p className="text-muted-foreground animate-pulse">Loading story tree...</p>
                    </div>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-3 sm:gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>
                    <div className="flex-1 min-w-0">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight flex items-center gap-2">
                            <GitBranch className="h-4 w-4 text-primary" />
                            <span className="truncate">Branching Tree</span>
                        </h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground truncate">
                            {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'} in this story
                        </p>
                    </div>
                </header>

                {/* Controls */}
                <div className="px-3 sm:px-4 py-2 sm:py-3 border-b border-border flex items-center justify-between gap-2 bg-card/20">
                    <Link href={`/stories/${storySlug}`}>
                        <Button variant="ghost" size="sm" className="h-8 text-xs font-medium text-muted-foreground hover:text-foreground">
                            ← Back to Story
                        </Button>
                    </Link>
                    <div className="flex gap-1.5 sm:gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={expandAll}
                            className="h-7 sm:h-8 px-2 sm:px-3 text-[10px] sm:text-xs font-medium border-border"
                        >
                            Expand All
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={collapseAll}
                            className="h-7 sm:h-8 px-2 sm:px-3 text-[10px] sm:text-xs font-medium border-border"
                        >
                            Collapse
                        </Button>
                    </div>
                </div>

                {/* Tree Visualization Area */}
                <div className="flex-1 p-3 sm:p-6 overflow-auto">
                    <div className="max-w-2xl mx-auto space-y-3 sm:space-y-4 relative">
                        {/* Central Timeline Line */}
                        <div className="absolute left-[26px] sm:left-8 top-4 bottom-4 w-px bg-border" />

                        {treeData.map((node, idx) => renderNode(node, idx === treeData.length - 1))}

                        {chapters.length === 0 && (
                            <div className="text-center py-16 sm:py-20">
                                <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                                    <GitBranch className="h-8 w-8 text-primary" />
                                </div>
                                <h2 className="text-lg font-bold text-foreground mb-2">No chapters yet</h2>
                                <p className="text-muted-foreground text-sm">This story doesn't have any chapters.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
