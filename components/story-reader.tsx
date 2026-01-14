'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, BookMarked, Share2, GitBranch, Maximize2 } from 'lucide-react'
import { PathwayBar } from './pathway-bar'
import { BranchIndicator } from './branch-indicator'

interface Chapter {
  id: string
  number: number
  title: string
  content: string
  branches: number
  hasBranches: boolean
}

const SAMPLE_CHAPTERS: Chapter[] = [
  {
    id: 'ch1',
    number: 1,
    title: 'The Beginning',
    content: `The shuttle descended through the amber clouds of Kepler-442b, its hull singing with the friction of re-entry. Through the viewport, Dr. Sarah could see the rust-colored terrain below, untouched by human hands for three centuries.

"Atmospheric composition nominal," her AI companion announced. "Detecting signs of the original colony."

She clutched the worn leather journal in her lap—the only surviving record from the Lost Colony expedition. Inside were coordinates, fragmentary notes, and a single line that had haunted her dreams: "If you're reading this, the alternate timeline theory was correct."

The shuttle touched down with a gentle thud. Dust swirled outside like ancient ghosts welcoming her home. Sarah took a deep breath, knowing that whatever she discovered in the next few hours would either confirm humanity's greatest achievement or expose its darkest secret.

Her hand hovered over the door release. Behind her lay centuries of unanswered questions. Ahead lay the truth—or an even deeper mystery.`,
    branches: 3,
    hasBranches: true,
  },
  {
    id: 'ch2',
    number: 2,
    title: 'First Footsteps',
    content: `The ground was warm beneath her boots, warmer than Earth soil had ever been. The air held strange metallic notes—iron oxide perhaps, but with something else beneath it. Something engineered.

Sarah activated her suit's scanner. The readings came back impossible. Immediately.

"There are structures here," the AI said, its tone shifting to something approximating concern. "Geometric. Recent."

Recent. The colony had disappeared 300 years ago. The canyon system rose before her like jagged teeth, and Sarah realized with sudden clarity why the original scouts had never returned. Someone—or something—had been waiting.

A sound cut through the thin atmosphere. Rhythmic. Mechanical. Close.

Sarah's heart hammered in her chest. Every instinct screamed at her to run back to the shuttle. But the journal in her pocket pulled at her like gravity itself.`,
    branches: 2,
    hasBranches: true,
  },
]

interface StoryReaderProps {
  story: any
  onBack: () => void
  onToggleExpansions: () => void
  onOpenGraph: () => void
  onOpenComparison: () => void
  showExpansions: boolean
}

export function StoryReader({ story, onBack, onToggleExpansions, onOpenGraph, onOpenComparison, showExpansions }: StoryReaderProps) {
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0)
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null)

  const currentChapter = SAMPLE_CHAPTERS[currentChapterIndex]
  const hasNextChapter = currentChapterIndex < SAMPLE_CHAPTERS.length - 1
  const hasPrevChapter = currentChapterIndex > 0

  const handleNextChapter = () => {
    if (hasNextChapter) {
      setCurrentChapterIndex(currentChapterIndex + 1)
    }
  }

  const handlePrevChapter = () => {
    if (hasPrevChapter) {
      setCurrentChapterIndex(currentChapterIndex - 1)
    }
  }

  return (
    <div className={`flex-1 flex flex-col h-full overflow-hidden transition-all ${showExpansions ? 'w-3/4' : 'w-full'}`}>
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-border bg-card/50 backdrop-blur-sm flex items-center justify-between">
        <button
          onClick={onBack}
          className="p-2 hover:bg-muted rounded-lg transition-colors"
        >
          <ChevronLeft size={24} className="text-foreground" />
        </button>
        <div className="flex-1 mx-3">
          <h1 className="text-sm font-semibold text-foreground truncate">{story.title}</h1>
          <p className="text-xs text-muted-foreground">Chapter {currentChapter.number}: {currentChapter.title}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenGraph}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
            title="View story graph"
          >
            <GitBranch size={20} className="text-foreground" />
          </button>
          <button
            onClick={onToggleExpansions}
            className={`p-2 rounded-lg transition-colors ${showExpansions ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
          >
            <Share2 size={20} />
          </button>
        </div>
      </div>

      {/* Story Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 story-text">
        <h2 className="text-2xl font-serif font-bold text-foreground mb-6">{currentChapter.title}</h2>
        <div className="text-foreground/90 whitespace-pre-wrap leading-relaxed space-y-4 text-sm">
          {currentChapter.content.split('\n\n').map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>

        {/* Branch Indicators */}
        {currentChapter.hasBranches && (
          <BranchIndicator
            branchCount={currentChapter.branches}
            onSelectBranch={setSelectedBranch}
            onCompare={onOpenComparison}
            selectedBranch={selectedBranch}
          />
        )}
      </div>

      {/* Navigation */}
      <div className="px-4 pb-4 pt-3 border-t border-border bg-card/50 backdrop-blur-sm space-y-3">
        <PathwayBar currentIndex={currentChapterIndex} totalChapters={SAMPLE_CHAPTERS.length} />
        
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrevChapter}
            disabled={!hasPrevChapter}
            className="flex-1 p-3 bg-muted hover:bg-muted/80 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-semibold text-foreground transition-colors flex items-center justify-center gap-2"
          >
            <ChevronLeft size={18} />
            Previous
          </button>
          <button
            onClick={handleNextChapter}
            disabled={!hasNextChapter}
            className="flex-1 p-3 bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-semibold text-primary-foreground transition-colors flex items-center justify-center gap-2"
          >
            Next
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}
