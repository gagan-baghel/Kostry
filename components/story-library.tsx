'use client'

import { useState } from 'react'
import { Heart, BookOpen, Users, Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Story {
  id: string
  title: string
  author: string
  description: string
  mode: 'solo' | 'collaborative' | 'open-universe'
  chapters: number
  likes: number
  branches: number
  featured: boolean
}

const SAMPLE_STORIES: Story[] = [
  {
    id: '1',
    title: 'The Last Colony',
    author: 'Sarah Chen',
    description: 'A sci-fi epic about humanity\'s final settlement beyond the stars.',
    mode: 'collaborative',
    chapters: 12,
    likes: 2847,
    branches: 24,
    featured: true,
  },
  {
    id: '2',
    title: 'Echoes of Tomorrow',
    author: 'Marcus Reid',
    description: 'Time-bending mysteries where every choice reshapes reality.',
    mode: 'open-universe',
    chapters: 8,
    likes: 1923,
    branches: 156,
    featured: true,
  },
  {
    id: '3',
    title: 'The Lost Archive',
    author: 'Elena Vasquez',
    description: 'A fantasy quest to recover forbidden knowledge.',
    mode: 'solo',
    chapters: 15,
    likes: 3102,
    branches: 5,
    featured: false,
  },
]

const modeIcons = {
  solo: BookOpen,
  collaborative: Users,
  'open-universe': Globe,
}

const modeLabels = {
  solo: 'Solo',
  collaborative: 'Collaborative',
  'open-universe': 'Open Universe',
}

interface StoryLibraryProps {
  onSelectStory: (story: Story) => void
  onCreateStory: () => void
}

export function StoryLibrary({ onSelectStory, onCreateStory }: StoryLibraryProps) {
  const [liked, setLiked] = useState<Set<string>>(new Set())

  const toggleLike = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const newLiked = new Set(liked)
    if (newLiked.has(id)) {
      newLiked.delete(id)
    } else {
      newLiked.add(id)
    }
    setLiked(newLiked)
  }

  return (
    <div className="w-full h-full overflow-y-auto bg-background px-4 pt-6 pb-20">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-foreground mb-2">Kostry</h1>
        <p className="text-muted-foreground text-sm">Where readers become co-authors</p>
      </div>

      {/* Featured Section */}
      <div className="mb-8">
        <h2 className="text-lg font-semibold text-foreground mb-4">Featured Stories</h2>
        <div className="space-y-3">
          {SAMPLE_STORIES.filter(s => s.featured).map(story => {
            const ModeIcon = modeIcons[story.mode as keyof typeof modeIcons]
            return (
              <button
                key={story.id}
                onClick={() => onSelectStory(story)}
                className="w-full text-left p-4 bg-card hover:bg-card/80 rounded-lg border border-border transition-all active:scale-95"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="text-foreground font-semibold line-clamp-1">{story.title}</h3>
                    <p className="text-xs text-muted-foreground">{story.author}</p>
                  </div>
                  <button
                    onClick={(e) => toggleLike(story.id, e)}
                    className="flex-shrink-0 ml-2"
                  >
                    <Heart
                      size={18}
                      className={liked.has(story.id) ? 'fill-primary text-primary' : 'text-muted-foreground'}
                    />
                  </button>
                </div>
                <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{story.description}</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <ModeIcon size={14} />
                      {modeLabels[story.mode as keyof typeof modeLabels]}
                    </span>
                    <span>{story.chapters} chapters</span>
                  </div>
                  <span className="text-xs font-medium text-primary">{story.branches} branches</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* All Stories */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-4">All Stories</h2>
        <div className="space-y-3">
          {SAMPLE_STORIES.map(story => {
            const ModeIcon = modeIcons[story.mode as keyof typeof modeIcons]
            return (
              <button
                key={story.id}
                onClick={() => onSelectStory(story)}
                className="w-full text-left p-3 bg-card/50 hover:bg-card rounded-lg border border-border/50 hover:border-border transition-all active:scale-95"
              >
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-semibold text-foreground line-clamp-1">{story.title}</h3>
                  <button onClick={(e) => toggleLike(story.id, e)}>
                    <Heart
                      size={16}
                      className={liked.has(story.id) ? 'fill-primary text-primary' : 'text-muted-foreground'}
                    />
                  </button>
                </div>
                <p className="text-xs text-muted-foreground mb-2">{story.author}</p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ModeIcon size={12} />
                  <span>{story.chapters} chapters</span>
                  <span>•</span>
                  <span className="text-primary">{story.branches} branches</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Create Button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background to-transparent">
        <Button 
          onClick={onCreateStory}
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-6"
        >
          Create Your Story
        </Button>
      </div>
    </div>
  )
}
