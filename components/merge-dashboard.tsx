'use client'

import { useState } from 'react'
import { Check, X, MessageCircle, TrendingUp, Clock, AlertCircle } from 'lucide-react'
import { MergeRequestDetail } from './merge-request-detail'

interface MergeRequest {
  id: string
  title: string
  author: string
  chapterReference: string
  excerpt: string
  status: 'pending' | 'approved' | 'rejected'
  communityVotes: number
  communityScore: number
  quality: 'high' | 'medium' | 'low'
  submittedAt: string
  reviewComments: number
}

const SAMPLE_MERGE_REQUESTS: MergeRequest[] = [
  {
    id: 'mr1',
    title: 'The Colony Awakens',
    author: 'Jordan Lee',
    chapterReference: 'After Chapter 4',
    excerpt: 'The ancient structures hummed with renewed power, awakening after centuries of silence. Sarah watched in awe as holographic displays flickered to life, revealing star maps and data that rewritten humanity\'s history.',
    status: 'pending',
    communityVotes: 847,
    communityScore: 89,
    quality: 'high',
    submittedAt: '2 days ago',
    reviewComments: 23,
  },
  {
    id: 'mr2',
    title: 'The Signal Response',
    author: 'Alex Morgan',
    chapterReference: 'Alternative to Chapter 5',
    excerpt: 'Instead of running, Sarah transmitted a response to the signal. The reply came instantly, in perfect English, from a voice that sounded exactly like her own.',
    status: 'pending',
    communityVotes: 512,
    communityScore: 72,
    quality: 'medium',
    submittedAt: '5 days ago',
    reviewComments: 12,
  },
  {
    id: 'mr3',
    title: 'Reunion with Command',
    author: 'Casey Blue',
    chapterReference: 'After Chapter 3',
    excerpt: 'The encrypted transmission finally crackled through the interference. Command was alive. They had been waiting for her.',
    status: 'approved',
    communityVotes: 623,
    communityScore: 94,
    quality: 'high',
    submittedAt: '1 week ago',
    reviewComments: 34,
  },
  {
    id: 'mr4',
    title: 'Time Loop Revelation',
    author: 'Sam Rivers',
    chapterReference: 'Alternative to Chapter 2',
    excerpt: 'Dr. Sarah suddenly understood the truth. This wasn\'t a rescue mission. It was a test. And she had failed it seventeen times before.',
    status: 'rejected',
    communityVotes: 234,
    communityScore: 45,
    quality: 'low',
    submittedAt: '10 days ago',
    reviewComments: 8,
  },
]

interface MergeDashboardProps {
  storyId?: string
  onNavigateToStory?: (storyId: string) => void
}

export function MergeDashboard({ storyId, onNavigateToStory }: MergeDashboardProps) {
  const [selectedMR, setSelectedMR] = useState<MergeRequest | null>(null)
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending')

  const filteredMRs = filter === 'all' ? SAMPLE_MERGE_REQUESTS : SAMPLE_MERGE_REQUESTS.filter(mr => mr.status === filter)

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-primary/10 text-primary border-primary/30'
      case 'approved':
        return 'bg-secondary/10 text-secondary border-secondary/30'
      case 'rejected':
        return 'bg-destructive/10 text-destructive border-destructive/30'
      default:
        return 'bg-muted/10 text-muted-foreground border-muted/30'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock size={16} />
      case 'approved':
        return <Check size={16} />
      case 'rejected':
        return <X size={16} />
      default:
        return null
    }
  }

  const getQualityColor = (quality: string) => {
    switch (quality) {
      case 'high':
        return 'text-secondary'
      case 'medium':
        return 'text-primary'
      case 'low':
        return 'text-destructive'
      default:
        return 'text-muted-foreground'
    }
  }

  if (selectedMR) {
    return (
      <MergeRequestDetail
        mergeRequest={selectedMR}
        onBack={() => setSelectedMR(null)}
        onApprove={() => {
          setSelectedMR(null)
        }}
        onReject={() => {
          setSelectedMR(null)
        }}
      />
    )
  }

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border bg-card/50 backdrop-blur-sm">
        <h2 className="text-lg font-semibold text-foreground mb-3">Merge Requests</h2>
        
        {/* Filter Tabs */}
        <div className="flex gap-2 -mx-4 px-4 overflow-x-auto">
          {(['all', 'pending', 'approved', 'rejected'] as const).map(f => {
            const count = f === 'all' ? SAMPLE_MERGE_REQUESTS.length : SAMPLE_MERGE_REQUESTS.filter(mr => mr.status === f).length
            return (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === f
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)} ({count})
              </button>
            )
          })}
        </div>
      </div>

      {/* MR List */}
      <div className="flex-1 overflow-y-auto space-y-2 p-4">
        {filteredMRs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <AlertCircle size={32} className="text-muted-foreground mb-2 opacity-50" />
            <p className="text-sm text-muted-foreground">No merge requests in this category</p>
          </div>
        ) : (
          filteredMRs.map(mr => (
            <button
              key={mr.id}
              onClick={() => setSelectedMR(mr)}
              className="w-full text-left p-3 bg-card border border-border rounded-lg hover:border-primary/50 transition-all active:scale-95"
            >
              {/* Header Row */}
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <h3 className="font-semibold text-foreground text-sm line-clamp-1 mb-1">{mr.title}</h3>
                  <p className="text-xs text-muted-foreground">{mr.author}</p>
                </div>
                <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold ${getStatusColor(mr.status)}`}>
                  {getStatusIcon(mr.status)}
                  {mr.status.charAt(0).toUpperCase() + mr.status.slice(1)}
                </div>
              </div>

              {/* Content */}
              <p className="text-xs text-muted-foreground mb-2">{mr.chapterReference}</p>
              <p className="text-xs text-foreground/70 mb-3 line-clamp-2">{mr.excerpt}</p>

              {/* Stats */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <TrendingUp size={14} className={getQualityColor(mr.quality)} />
                    {mr.communityScore}% quality
                  </span>
                  <span className="flex items-center gap-1 text-primary">
                    <MessageCircle size={14} />
                    {mr.communityVotes} votes
                  </span>
                </div>
                <span className="text-muted-foreground">{mr.submittedAt}</span>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Summary */}
      <div className="px-4 py-3 border-t border-border bg-card/50 text-xs text-muted-foreground">
        <p>Showing {filteredMRs.length} request{filteredMRs.length !== 1 ? 's' : ''}</p>
      </div>
    </div>
  )
}
