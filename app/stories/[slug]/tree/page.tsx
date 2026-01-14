'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { GitBranch, BookOpen, ArrowLeft, ZoomIn, ZoomOut, ChevronDown, ChevronRight } from 'lucide-react';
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
                <div className={`relative pl-16 group ${node.level > 0 ? 'ml-8' : ''}`}>
                    {/* Connector Dot */}
                    <div className={`absolute left-[30px] top-6 h-3 w-3 rounded-full border-2 bg-[#0a0a0a] z-10 
                        ${node.branchType === 'canonical' ? 'border-primary' : 'border-purple-500'}`}
                    />

                    {/* Branch Line (if fanfic) */}
                    {node.branchType === 'fanfiction' && (
                        <div className="absolute left-[33px] top-7 w-8 h-8 border-l border-b border-dashed border-purple-500/30 rounded-bl-xl -z-0" />
                    )}

                    <div className={`
                        p-4 rounded-xl border transition-all duration-300 relative
                        ${node.branchType === 'canonical'
                            ? 'bg-white/[0.03] border-white/5 hover:border-primary/30 hover:bg-white/[0.05]'
                            : 'bg-purple-500/[0.02] border-purple-500/10 hover:border-purple-500/30'}
                    `}>
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                    {/* Expand/Collapse Button */}
                                    {hasChildren && (
                                        <button
                                            onClick={(e) => {
                                                e.preventDefault();
                                                toggleNode(node._id);
                                            }}
                                            className="p-1 hover:bg-white/10 rounded transition-colors"
                                        >
                                            {isExpanded ? (
                                                <ChevronDown className="h-3 w-3 text-white/60" />
                                            ) : (
                                                <ChevronRight className="h-3 w-3 text-white/60" />
                                            )}
                                        </button>
                                    )}
                                    <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold border 
                                        ${node.branchType === 'canonical'
                                            ? 'bg-white/5 text-white/80 border-white/10'
                                            : 'bg-purple-500/10 text-purple-400 border-purple-500/20'}`}>
                                        Chapter {node.chapterNumber}
                                    </span>
                                    {hasChildren && (
                                        <span className="text-[10px] text-white/30">
                                            {node.children.length} {node.children.length === 1 ? 'branch' : 'branches'}
                                        </span>
                                    )}
                                    <span className="text-[10px] text-white/30">
                                        {new Date(node.createdAt).toLocaleDateString()}
                                    </span>
                                </div>
                                <Link href={`/stories/${storySlug}/chapters/${node.slug || node._id}`}>
                                    <h3 className="font-medium text-white/90 hover:text-white transition-colors">
                                        {node.title}
                                    </h3>
                                </Link>
                                <p className="text-xs text-white/40 mt-1">
                                    by {node.author?.displayName || 'Unknown'}
                                </p>
                            </div>
                            <Link href={`/stories/${storySlug}/chapters/${node.slug || node._id}`}>
                                <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 transition-opacity">
                                    <BookOpen className="h-4 w-4 text-white/60" />
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Render children if expanded */}
                {hasChildren && isExpanded && (
                    <div className="mt-4 space-y-4">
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
            <div className="min-h-screen bg-[#0a0a0a]">
                <Navbar />
                <div className="container mx-auto px-4 py-20 text-center">
                    <p className="text-white/40 animate-pulse">Loading story tree...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white/60 selection:bg-white/10 selection:text-white overflow-hidden flex flex-col">
            <Navbar />

            <div className="flex-1 flex flex-col">
                {/* Header */}
                <div className="container mx-auto px-4 py-6 border-b border-white/5 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link href={`/stories/${storySlug}`}>
                            <Button variant="ghost" size="icon" className="text-white/40 hover:text-white hover:bg-white/5 rounded-full">
                                <ArrowLeft className="h-5 w-5" />
                            </Button>
                        </Link>
                        <div>
                            <h1 className="text-lg font-bold text-white/90 flex items-center gap-2">
                                <GitBranch className="h-4 w-4 text-primary" />
                                Branching Tree
                            </h1>
                            <p className="text-xs text-white/40">Visualizing narrative paths</p>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={expandAll}
                            className="h-8 bg-transparent border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs"
                        >
                            Expand All
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={collapseAll}
                            className="h-8 bg-transparent border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs"
                        >
                            Collapse All
                        </Button>
                    </div>
                </div>

                {/* Tree Visualization Area */}
                <div className="flex-1 overflow-auto bg-[url('/grid.svg')] bg-repeat opacity-80 relative p-8">
                    <div className="max-w-4xl mx-auto space-y-4 relative">
                        {/* Central Timeline Line */}
                        <div className="absolute left-8 top-4 bottom-4 w-px bg-white/10" />

                        {treeData.map((node, idx) => renderNode(node, idx === treeData.length - 1))}

                        {chapters.length === 0 && (
                            <div className="text-center py-20 pl-8">
                                <GitBranch className="h-12 w-12 text-white/10 mx-auto mb-4" />
                                <p className="text-white/40">No chapters found in this tree.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
