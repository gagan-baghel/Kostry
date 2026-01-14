'use client'

import { useState } from 'react'
import { X, BookOpen, Users, Globe } from 'lucide-react'
import { StoryCreationForm } from './story-creation-form'

type CreationMode = 'solo' | 'collaborative' | 'open-universe' | null

interface StoryCreationModalProps {
  onClose: () => void
  onCreateStory: (story: any) => void
}

const CREATION_MODES = [
  {
    id: 'solo',
    title: 'Solo Story',
    icon: BookOpen,
    description: 'You control the narrative. Readers can create "Community Expansions" clearly labeled as such.',
    benefits: ['Full creative control', 'Clear ownership', 'Simple workflow'],
    color: 'bg-blue-500/10 border-blue-500/30 hover:border-blue-500/50',
    accentColor: 'text-blue-400',
  },
  {
    id: 'collaborative',
    title: 'Collaborative Story',
    icon: Users,
    description: 'Share writing duties with invited co-authors. Merge requests require group approval.',
    benefits: ['Shared authorship', 'Team decisions', 'Balanced control'],
    color: 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-500/50',
    accentColor: 'text-emerald-400',
  },
  {
    id: 'open-universe',
    title: 'Open Universe',
    icon: Globe,
    description: 'Anyone can branch the narrative. You approve which branches become official canon.',
    benefits: ['Community-driven', 'Multiple timelines', 'Inclusive creation'],
    color: 'bg-purple-500/10 border-purple-500/30 hover:border-purple-500/50',
    accentColor: 'text-purple-400',
  },
]

export function StoryCreationModal({ onClose, onCreateStory }: StoryCreationModalProps) {
  const [selectedMode, setSelectedMode] = useState<CreationMode>(null)

  const handleCreateStory = (storyData: any) => {
    onCreateStory({ ...storyData, mode: selectedMode })
    onClose()
  }

  if (selectedMode) {
    return (
      <StoryCreationForm
        mode={selectedMode}
        onClose={onClose}
        onCreateStory={handleCreateStory}
        onBack={() => setSelectedMode(null)}
      />
    )
  }

  return (
    <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 flex flex-col">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border flex items-center justify-between bg-card/50">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Create Your Story</h2>
          <p className="text-xs text-muted-foreground mt-1">Choose how you want to collaborate</p>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-muted rounded-lg transition-colors"
        >
          <X size={20} className="text-foreground" />
        </button>
      </div>

      {/* Mode Selection */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-3">
        {CREATION_MODES.map(mode => {
          const Icon = mode.icon
          return (
            <button
              key={mode.id}
              onClick={() => setSelectedMode(mode.id as CreationMode)}
              className={`w-full text-left p-4 rounded-lg border transition-all active:scale-95 ${mode.color}`}
            >
              <div className="flex items-start gap-3">
                <div className={`p-3 rounded-lg bg-card ${mode.accentColor}`}>
                  <Icon size={20} />
                </div>
                <div className="flex-1">
                  <h3 className={`font-semibold ${mode.accentColor} mb-1`}>{mode.title}</h3>
                  <p className="text-xs text-muted-foreground mb-3">{mode.description}</p>
                  <div className="flex flex-wrap gap-1">
                    {mode.benefits.map(benefit => (
                      <span key={benefit} className="px-2 py-0.5 rounded text-xs bg-card/50 text-foreground/70">
                        {benefit}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Info Section */}
      <div className="px-4 py-4 border-t border-border bg-card/50 text-xs text-muted-foreground">
        <p>You can change story settings after creation. All stories support multiple narrative branches.</p>
      </div>
    </div>
  )
}
