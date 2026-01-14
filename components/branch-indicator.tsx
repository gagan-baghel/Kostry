'use client'

import { useState } from 'react'
import { GitBranch, ChevronDown, Columns2 } from 'lucide-react'

interface BranchIndicatorProps {
  branchCount: number
  onSelectBranch: (branch: string | null) => void
  onCompare: () => void
  selectedBranch: string | null
}

const SAMPLE_BRANCHES = [
  {
    id: 'b1',
    title: 'She runs back to the shuttle',
    description: 'Safety first',
    votes: 324,
  },
  {
    id: 'b2',
    title: 'She investigates the sound',
    description: 'Courage over caution',
    votes: 542,
  },
  {
    id: 'b3',
    title: 'She signals the AI for backup',
    description: 'Work together',
    votes: 198,
  },
]

export function BranchIndicator({ branchCount, onSelectBranch, onCompare, selectedBranch }: BranchIndicatorProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="mt-8 pt-8 border-t border-border">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full p-4 bg-card border border-border rounded-lg hover:border-primary/50 transition-colors flex items-center justify-between group"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg group-hover:bg-primary/20 transition-colors">
            <GitBranch size={18} className="text-primary" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-foreground">{branchCount} Possible Paths</p>
            <p className="text-xs text-muted-foreground">What happens next?</p>
          </div>
        </div>
        <ChevronDown
          size={18}
          className={`text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="mt-2 space-y-2 animate-in fade-in slide-in-from-top-2">
          {SAMPLE_BRANCHES.map(branch => (
            <div key={branch.id}>
              <button
                onClick={() => {
                  onSelectBranch(branch.id)
                  setExpanded(false)
                }}
                className={`w-full p-3 rounded-lg border text-left transition-all ${
                  selectedBranch === branch.id
                    ? 'bg-primary/10 border-primary'
                    : 'bg-card/50 border-border hover:border-primary/30'
                }`}
              >
                <p className="text-sm font-medium text-foreground">{branch.title}</p>
                <p className="text-xs text-muted-foreground mt-1">{branch.description}</p>
                <p className="text-xs text-primary font-semibold mt-2">{branch.votes} readers chose this</p>
              </button>
              {selectedBranch === branch.id && (
                <button
                  onClick={onCompare}
                  className="w-full mt-2 p-2 text-xs font-semibold bg-card border border-border/50 rounded-lg hover:border-secondary text-secondary flex items-center justify-center gap-2 transition-colors"
                >
                  <Columns2 size={14} />
                  Compare with another branch
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
