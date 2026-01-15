'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { GitBranch, BookOpen, ArrowLeft, Filter, ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

interface Chapter {
    _id: string;
    chapterNumber: string;
    title: string;
    slug?: string;
    branchType: 'canonical' | 'fanfiction' | 'pending' | 'rejected' | 'independent';
    author: {
        username: string;
        displayName: string;
    };
    parentChapter?: string;
    rejectionMetadata?: {
        rejectedAt: string;
        rejectedBy: {
            username: string;
            displayName: string;
        };
        reason?: string;
    };
    createdAt: string;
}

interface TreeNode extends Chapter {
    children: TreeNode[];
    level: number;
}

interface UniverseStats {
    total: number;
    canonical: number;
    fanfiction: number;
    independent: number;
    rejected: number;
    pending: number;
}

const BRANCH_TYPE_CONFIG = {
    canonical: {
        label: 'Canonical',
        color: 'text-primary',
        bgColor: 'bg-primary/10',
        borderColor: 'border-primary/20',
        icon: '✓',
    },
    fanfiction: {
        label: 'Fan Fiction',
        color: 'text-purple-400',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
        icon: '★',
    },
    independent: {
        label: 'Independent',
        color: 'text-purple-400',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
        icon: '★',
    },
    rejected: {
        label: 'Rejected',
        color: 'text-red-400',
        bgColor: 'bg-red-500/10',
        borderColor: 'border-red-500/20',
        icon: '✗',
    },
    pending: {
        label: 'Pending',
        color: 'text-amber-400',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/20',
        icon: '⏳',
    },
};

export default function StoryUniversePage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();
    const storySlug = params.slug as string;
    const focusChapterId = searchParams.get('focus');

    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [stats, setStats] = useState<UniverseStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
    const [activeFilter, setActiveFilter] = useState<string>('all');

    useEffect(() => {
        fetchUniverseData();
    }, [storySlug]);

    const fetchUniverseData = async () => {
        try {
            const response = await fetch(`/api/stories/${storySlug}/universe`);
            if (response.ok) {
                const data = await response.json();
                setChapters(data.chapters);
                setStats(data.stats);
                // Expand all nodes by default
                const allIds = data.chapters.map((ch: Chapter) => ch._id);
                setExpandedNodes(new Set(allIds));
            }
        } catch (error) {
            console.error('Failed to fetch universe data:', error);
        } finally {
            setLoading(false);
        }
    };

    // Filter chapters based on active filter
    const filteredChapters = useMemo(() => {
        if (activeFilter === 'all') return chapters;
        return chapters.filter(ch => ch.branchType === activeFilter);
    }, [chapters, activeFilter]);

    // Build hierarchical tree structure
    const treeData = useMemo(() => {
        const buildTree = (parentId: string | null | undefined, level: number = 0): TreeNode[] => {
            return filteredChapters
                .filter(ch => (parentId ? ch.parentChapter === parentId : !ch.parentChapter))
                .map(ch => ({
                    ...ch,
                    children: buildTree(ch._id, level + 1),
                    level
                }))
                .sort((a, b) => {
                    // Sort canonical before others, then by creation date
                    if (a.branchType !== b.branchType) {
                        return a.branchType === 'canonical' ? -1 : 1;
                    }
                    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                });
        };
        return buildTree(null);
    }, [filteredChapters]);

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
        const allIds = filteredChapters.map(ch => ch._id);
        setExpandedNodes(new Set(allIds));
    };

    const collapseAll = () => {
        setExpandedNodes(new Set());
    };

    const renderNode = (node: TreeNode) => {
        const isExpanded = expandedNodes.has(node._id);
        const hasChildren = node.children.length > 0;
        const isFocused = focusChapterId === node._id;
        const config = BRANCH_TYPE_CONFIG[node.branchType];

        return (
            <div key={node._id} className="relative">
                <div className={cn(
                    "relative pl-8 sm:pl-16 group",
                    node.level > 0 && "ml-4 sm:ml-8",
                    isFocused && "ring-2 ring-primary rounded-xl"
                )}>
                    {/* Connector Dot */}
                    <div className={cn(
                        "absolute left-[14px] sm:left-[30px] top-4 sm:top-6 h-2 w-2 sm:h-3 sm:w-3 rounded-full border-2 bg-background z-10",
                        config.borderColor.replace('border-', 'border-')
                    )} />

                    {/* Branch Line */}
                    {node.branchType !== 'canonical' && (
                        <div className={cn(
                            "absolute left-[16px] sm:left-[33px] top-5 sm:top-7 w-4 sm:w-8 h-4 sm:h-8 border-l border-b border-dashed rounded-bl-xl -z-0",
                            config.borderColor.replace('border-', 'border-').replace('/20', '/30')
                        )} />
                    )}

                    <div className={cn(
                        "p-2.5 sm:p-4 rounded-lg sm:rounded-xl border transition-all duration-300 relative",
                        config.bgColor,
                        config.borderColor,
                        "hover:border-opacity-50"
                    )}>
                        <div className="flex items-start justify-between gap-2 sm:gap-4">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1 sm:gap-2 mb-1.5 sm:mb-2 flex-wrap">
                                    {/* Expand/Collapse Button */}
                                    {hasChildren && (
                                        <button
                                            onClick={(e) => {
                                                e.preventDefault();
                                                toggleNode(node._id);
                                            }}
                                            className="p-0.5 sm:p-1 hover:bg-white/10 rounded transition-colors"
                                        >
                                            {isExpanded ? (
                                                <ChevronDown className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-muted-foreground" />
                                            ) : (
                                                <ChevronRight className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-muted-foreground" />
                                            )}
                                        </button>
                                    )}
                                    <span className={cn(
                                        "px-1.5 sm:px-2 py-0.5 rounded text-[8px] sm:text-[10px] uppercase tracking-wider font-bold border",
                                        config.bgColor,
                                        config.color,
                                        config.borderColor
                                    )}>
                                        {config.icon} Ch. {node.chapterNumber}
                                    </span>
                                    <span className={cn("text-[8px] sm:text-[10px] font-bold", config.color)}>
                                        {config.label}
                                    </span>
                                    {hasChildren && (
                                        <span className="text-[8px] sm:text-[10px] text-muted-foreground hidden sm:inline">
                                            {node.children.length} {node.children.length === 1 ? 'branch' : 'branches'}
                                        </span>
                                    )}
                                    <span className="text-[8px] sm:text-[10px] text-muted-foreground hidden sm:inline">
                                        {new Date(node.createdAt).toLocaleDateString()}
                                    </span>
                                </div>
                                <Link href={`/stories/${storySlug}/chapters/${node.slug || node._id}`}>
                                    <h3 className="text-sm sm:text-base font-bold text-foreground hover:text-primary transition-colors line-clamp-2">
                                        {node.title}
                                    </h3>
                                </Link>
                                <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5 sm:mt-1 truncate">
                                    by {node.author?.displayName || 'Unknown'}
                                </p>
                                {node.rejectionMetadata && (
                                    <div className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-red-400/80 italic line-clamp-2">
                                        Rejected: {node.rejectionMetadata.reason || 'No reason provided'}
                                    </div>
                                )}
                            </div>
                            <Link href={`/stories/${storySlug}/chapters/${node.slug || node._id}`} className="hidden sm:block">
                                <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8">
                                    <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Render children if expanded */}
                {hasChildren && isExpanded && (
                    <div className="mt-2 sm:mt-4 space-y-2 sm:space-y-4">
                        {node.children.map((child) => renderNode(child))}
                    </div>
                )}
            </div>
        );
    };

    if (loading) {
        return (
            <MainLayout>
                <div className="p-20 text-center">
                    <p className="text-muted-foreground animate-pulse">Loading universe...</p>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex flex-col min-h-screen pb-20 sm:pb-0">
                {/* Sticky Header */}
                <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-3 sm:gap-8">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-8 w-8 sm:h-9 sm:w-9"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                    </Button>
                    <div className="flex-1">
                        <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight flex items-center gap-1.5 sm:gap-2">
                            <GitBranch className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                            <span className="truncate">Story Universe</span>
                        </h1>
                        <p className="text-[10px] sm:text-xs text-muted-foreground">
                            {stats?.total || 0} total chapters
                        </p>
                    </div>
                </header>

                {/* Stats Bar */}
                {stats && (
                    <div className="border-b border-border bg-card/30 px-2 sm:px-4 py-2 sm:py-3">
                        <div className="flex gap-2 sm:gap-4 text-xs sm:text-sm overflow-x-auto no-scrollbar">
                            <button
                                onClick={() => setActiveFilter('all')}
                                className={cn(
                                    "px-2 sm:px-3 py-1 sm:py-1.5 rounded-full font-bold transition-colors whitespace-nowrap text-[10px] sm:text-sm",
                                    activeFilter === 'all'
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-card border border-border text-muted-foreground hover:text-foreground"
                                )}
                            >
                                All ({stats.total})
                            </button>
                            {stats.canonical > 0 && (
                                <button
                                    onClick={() => setActiveFilter('canonical')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap",
                                        activeFilter === 'canonical'
                                            ? "bg-primary text-primary-foreground"
                                            : "bg-card border border-border text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    ✓ Canonical ({stats.canonical})
                                </button>
                            )}
                            {(stats.fanfiction + stats.independent) > 0 && (
                                <button
                                    onClick={() => setActiveFilter('fanfiction')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap",
                                        activeFilter === 'fanfiction'
                                            ? "bg-purple-500 text-white"
                                            : "bg-card border border-border text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    ★ Fan Fiction ({stats.fanfiction + stats.independent})
                                </button>
                            )}
                            {stats.rejected > 0 && (
                                <button
                                    onClick={() => setActiveFilter('rejected')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap",
                                        activeFilter === 'rejected'
                                            ? "bg-red-500 text-white"
                                            : "bg-card border border-border text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    ✗ Rejected ({stats.rejected})
                                </button>
                            )}
                            {stats.pending > 0 && (
                                <button
                                    onClick={() => setActiveFilter('pending')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap",
                                        activeFilter === 'pending'
                                            ? "bg-amber-500 text-white"
                                            : "bg-card border border-border text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    ⏳ Pending ({stats.pending})
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {/* Controls */}
                <div className="border-b border-border px-2 sm:px-4 py-1.5 sm:py-2 flex justify-end gap-1.5 sm:gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={expandAll}
                        className="h-7 sm:h-8 text-[10px] sm:text-xs px-2 sm:px-3"
                    >
                        Expand All
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={collapseAll}
                        className="h-7 sm:h-8 text-[10px] sm:text-xs px-2 sm:px-3"
                    >
                        Collapse All
                    </Button>
                </div>

                {/* Tree Visualization */}
                <div className="flex-1 overflow-auto p-3 sm:p-6 md:p-8">
                    <div className="max-w-4xl mx-auto space-y-2 sm:space-y-4 relative">
                        {/* Central Timeline Line */}
                        <div className="absolute left-4 sm:left-8 top-2 sm:top-4 bottom-2 sm:bottom-4 w-px bg-border" />

                        {treeData.map((node) => renderNode(node))}

                        {filteredChapters.length === 0 && (
                            <div className="text-center py-20 pl-8">
                                <GitBranch className="h-12 w-12 text-muted-foreground/20 mx-auto mb-4" />
                                <p className="text-muted-foreground">
                                    {activeFilter === 'all'
                                        ? 'No chapters found in this universe.'
                                        : `No ${BRANCH_TYPE_CONFIG[activeFilter as keyof typeof BRANCH_TYPE_CONFIG]?.label.toLowerCase()} chapters found.`}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
