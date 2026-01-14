'use client'

import { X, ArrowRight } from 'lucide-react'

interface BranchComparisonProps {
  branch1Title: string
  branch2Title: string
  branch1Content: string
  branch2Content: string
  onClose: () => void
}

export function BranchComparison({
  branch1Title,
  branch2Title,
  branch1Content,
  branch2Content,
  onClose,
}: BranchComparisonProps) {
  return (
    <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border flex items-center justify-between bg-card/50">
        <h2 className="text-lg font-semibold text-foreground">Compare Branches</h2>
        <button
          onClick={onClose}
          className="p-2 hover:bg-muted rounded-lg transition-colors"
        >
          <X size={20} className="text-foreground" />
        </button>
      </div>

      {/* Comparison Container */}
      <div className="flex-1 overflow-hidden flex">
        {/* Branch 1 */}
        <div className="flex-1 flex flex-col border-r border-border">
          <div className="px-4 py-3 border-b border-border bg-card/50">
            <h3 className="text-sm font-semibold text-foreground">{branch1Title}</h3>
            <p className="text-xs text-primary mt-1">Choice A</p>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4 story-text text-xs">
            <p className="text-foreground/80 leading-relaxed">{branch1Content}</p>
          </div>
        </div>

        {/* Branch 2 */}
        <div className="flex-1 flex flex-col">
          <div className="px-4 py-3 border-b border-border bg-card/50">
            <h3 className="text-sm font-semibold text-foreground">{branch2Title}</h3>
            <p className="text-xs text-secondary mt-1">Choice B</p>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4 story-text text-xs">
            <p className="text-foreground/80 leading-relaxed">{branch2Content}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
