'use client'

import { useState } from 'react'
import { X, ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface StoryCreationFormProps {
  mode: 'solo' | 'collaborative' | 'open-universe'
  onClose: () => void
  onCreateStory: (story: any) => void
  onBack: () => void
}

export function StoryCreationForm({ mode, onClose, onCreateStory, onBack }: StoryCreationFormProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [firstChapter, setFirstChapter] = useState('')
  const [coAuthors, setCoAuthors] = useState('')

  const getModeLabel = () => {
    switch (mode) {
      case 'solo':
        return 'Solo Story'
      case 'collaborative':
        return 'Collaborative Story'
      case 'open-universe':
        return 'Open Universe'
      default:
        return 'Story'
    }
  }

  const handleSubmit = () => {
    if (title && description && firstChapter) {
      onCreateStory({
        title,
        description,
        firstChapter,
        coAuthors: mode === 'collaborative' ? coAuthors.split(',').filter(a => a.trim()) : [],
        mode,
      })
    }
  }

  const isValid = title.trim() && description.trim() && firstChapter.trim()

  return (
    <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 flex flex-col">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border flex items-center justify-between bg-card/50">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-1 hover:bg-muted rounded">
            <ChevronLeft size={20} className="text-foreground" />
          </button>
          <div>
            <h2 className="text-lg font-semibold text-foreground">{getModeLabel()}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Start your narrative journey</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-muted rounded-lg transition-colors"
        >
          <X size={20} className="text-foreground" />
        </button>
      </div>

      {/* Form Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        {/* Title */}
        <div>
          <label className="text-xs font-semibold text-foreground block mb-2">Story Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter your story title"
            maxLength={100}
            className="w-full px-3 py-2 bg-card border border-border rounded-lg text-foreground placeholder-muted-foreground focus:border-primary outline-none transition-colors"
          />
          <p className="text-xs text-muted-foreground mt-1">{title.length}/100</p>
        </div>

        {/* Description */}
        <div>
          <label className="text-xs font-semibold text-foreground block mb-2">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is your story about?"
            maxLength={500}
            rows={3}
            className="w-full px-3 py-2 bg-card border border-border rounded-lg text-foreground placeholder-muted-foreground focus:border-primary outline-none transition-colors resize-none"
          />
          <p className="text-xs text-muted-foreground mt-1">{description.length}/500</p>
        </div>

        {/* First Chapter */}
        <div>
          <label className="text-xs font-semibold text-foreground block mb-2">First Chapter</label>
          <textarea
            value={firstChapter}
            onChange={(e) => setFirstChapter(e.target.value)}
            placeholder="Begin your story here. Write at least 100 characters."
            maxLength={5000}
            rows={6}
            className="w-full px-3 py-2 bg-card border border-border rounded-lg text-foreground placeholder-muted-foreground focus:border-primary outline-none transition-colors resize-none text-sm leading-relaxed"
          />
          <p className="text-xs text-muted-foreground mt-1">{firstChapter.length}/5000</p>
        </div>

        {/* Co-authors for Collaborative mode */}
        {mode === 'collaborative' && (
          <div>
            <label className="text-xs font-semibold text-foreground block mb-2">Co-authors (Email)</label>
            <textarea
              value={coAuthors}
              onChange={(e) => setCoAuthors(e.target.value)}
              placeholder="Enter emails separated by commas (e.g., alice@example.com, bob@example.com)"
              rows={2}
              className="w-full px-3 py-2 bg-card border border-border rounded-lg text-foreground placeholder-muted-foreground focus:border-primary outline-none transition-colors resize-none text-sm"
            />
            <p className="text-xs text-muted-foreground mt-1">Invitations will be sent to co-authors</p>
          </div>
        )}

        {/* Mode Info */}
        <div className="p-3 bg-card/50 border border-border rounded-lg">
          <p className="text-xs font-semibold text-foreground mb-1">
            {mode === 'solo' && 'Your Readers Can:'}
            {mode === 'collaborative' && 'Your Team Can:'}
            {mode === 'open-universe' && 'Community Can:'}
          </p>
          <ul className="text-xs text-muted-foreground space-y-1">
            {mode === 'solo' && (
              <>
                <li>• Create clearly-labeled community expansions</li>
                <li>• Vote on which expansions you might adopt</li>
                <li>• Explore alternative paths you create</li>
              </>
            )}
            {mode === 'collaborative' && (
              <>
                <li>• Submit merge requests for new chapters</li>
                <li>• Vote on narrative branches</li>
                <li>• Approve/reject content as a team</li>
              </>
            )}
            {mode === 'open-universe' && (
              <>
                <li>• Branch from any chapter</li>
                <li>• Submit to merge queue for your approval</li>
                <li>• Create independent fan-fiction universes</li>
              </>
            )}
          </ul>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-4 border-t border-border bg-card/50 flex gap-2">
        <button
          onClick={onBack}
          className="flex-1 px-4 py-3 bg-muted hover:bg-muted/80 text-foreground rounded-lg font-semibold transition-colors"
        >
          Back
        </button>
        <button
          onClick={handleSubmit}
          disabled={!isValid}
          className="flex-1 px-4 py-3 bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-primary-foreground rounded-lg font-semibold transition-colors"
        >
          Create Story
        </button>
      </div>
    </div>
  )
}
