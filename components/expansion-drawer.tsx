'use client'

import { useState } from 'react'
import { Heart, MessageCircle, Check, Clock } from 'lucide-react'

interface Expansion {
  id: string
  title: string
  author: string
  excerpt: string
  likes: number
  status: 'approved' | 'pending' | 'fan-fiction'
  chapterReference: string
  votes: number
}

const SAMPLE_EXPANSIONS: Expansion[] = [
  {
    id: 'exp1',
    title: 'What if Sarah had a partner?',
    author: 'Alex Thompson',
    excerpt: 'Dr. Marcus had warned her not to go alone. Now, watching the sensor readings spike, Sarah wished she had listened.',
    likes: 287,
    status: 'approved',
    chapterReference: 'Chapter 1',
    votes: 156,
  },
  {
    id: 'exp2',
    title: 'The AI\'s Secret',
    author: 'Jordan Lee',
    excerpt: 'The AI had been silent for too long. Sarah finally realized—it was terrified of what it was about to tell her.',
    likes: 142,
    status: 'pending',
    chapterReference: 'Chapter 2',
    votes: 89,
  },
  {
    id: 'exp3',
    title: 'Three Hundred Years Ago',
    author: 'Casey Rivera',
    excerpt: 'The colony didn\'t disappear. They evolved. And now they were watching.',
    likes: 521,
    status: 'fan-fiction',
    chapterReference: 'Inspired by Chapter 1',
    votes: 234,
  },
  {
    id: 'exp4',
    title: 'The Signal',
    author: 'Morgan Blake',
    excerpt: 'Sarah recognized the pattern immediately. It was mathematics. Mathematics that shouldn\'t exist in this time.',
    likes: 198,
    status: 'approved',
    chapterReference: 'Chapter 2',
    votes: 124,
  },
]

interface ExpansionDrawerProps {
  story: any
}

export function ExpansionDrawer({ story }: ExpansionDrawerProps) {
  const [liked, setLiked] = useState<Set<string>>(new Set())

  const toggleLike = (id: string) => {
    const newLiked = new Set(liked)
    if (newLiked.has(id)) {
      newLiked.delete(id)
    } else {
      newLiked.add(id)
    }
    setLiked(newLiked)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-secondary/10 text-secondary border-secondary/30'
      case 'pending':
        return 'bg-primary/10 text-primary border-primary/30'
      case 'fan-fiction':
        return 'bg-muted/10 text-muted-foreground border-muted/30'
      default:
        return 'bg-muted/10 text-muted-foreground border-muted/30'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <Check size={14} />
      case 'pending':
        return <Clock size={14} />
      default:
        return null
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'approved':
        return 'Approved'
      case 'pending':
        return 'Pending'
      case 'fan-fiction':
        return 'Fan Fiction'
      default:
        return ''
    }
  }

  return (
    <div className="w-1/4 h-full bg-card border-l border-border flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border bg-card/50">
        <h3 className="font-semibold text-foreground text-sm">Expansions</h3>
        <p className="text-xs text-muted-foreground mt-1">{SAMPLE_EXPANSIONS.length} ways to continue</p>
      </div>

      {/* Expansions List - TikTok style scroll */}
      <div className="flex-1 overflow-y-auto space-y-2 p-3">
        {SAMPLE_EXPANSIONS.map(expansion => (
          <div
            key={expansion.id}
            className="p-3 bg-card/50 border border-border rounded-lg hover:border-primary/30 transition-colors cursor-pointer active:scale-95"
          >
            {/* Status Badge */}
            <div className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border text-xs font-semibold mb-2 ${getStatusColor(expansion.status)}`}>
              {getStatusIcon(expansion.status)}
              {getStatusLabel(expansion.status)}
            </div>

            {/* Title */}
            <h4 className="font-semibold text-foreground text-sm line-clamp-1 mb-1">
              {expansion.title}
            </h4>

            {/* Author */}
            <p className="text-xs text-muted-foreground mb-2">{expansion.author}</p>

            {/* Excerpt */}
            <p className="text-xs text-foreground/70 line-clamp-2 mb-3 leading-snug">
              {expansion.excerpt}
            </p>

            {/* Chapter Reference */}
            <p className="text-xs text-primary/70 mb-3">{expansion.chapterReference}</p>

            {/* Interactions */}
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => toggleLike(expansion.id)}
                  className="flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
                >
                  <Heart
                    size={14}
                    className={liked.has(expansion.id) ? 'fill-primary text-primary' : ''}
                  />
                  <span>{expansion.likes}</span>
                </button>
                <button className="flex items-center gap-1 text-muted-foreground hover:text-secondary transition-colors">
                  <MessageCircle size={14} />
                  <span>{expansion.votes}</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
