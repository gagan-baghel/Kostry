'use client'

import { useState } from 'react'
import { ChevronLeft, Check, X, MessageCircle, TrendingUp, User } from 'lucide-react'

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

interface MergeRequestDetailProps {
  mergeRequest: MergeRequest
  onBack: () => void
  onApprove: () => void
  onReject: () => void
}

const SAMPLE_COMMENTS = [
  {
    author: 'Reader123',
    text: 'This is incredible! The plot twist about the AI really fits with earlier hints.',
    votes: 124,
    timestamp: '1 day ago',
  },
  {
    author: 'StoryFan88',
    text: 'Love the pacing. This would make an amazing official chapter!',
    votes: 87,
    timestamp: '2 days ago',
  },
  {
    author: 'CriticalThinker',
    text: 'The science is a bit off in the third paragraph, but overall excellent work.',
    votes: 45,
    timestamp: '3 days ago',
  },
]

export function MergeRequestDetail({
  mergeRequest,
  onBack,
  onApprove,
  onReject,
}: MergeRequestDetailProps) {
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectForm, setShowRejectForm] = useState(false)
  const [actionTaken, setActionTaken] = useState<'approve' | 'reject' | null>(null)

  const handleApprove = () => {
    setActionTaken('approve')
    setTimeout(() => {
      onApprove()
    }, 1000)
  }

  const handleReject = () => {
    if (rejectReason.trim()) {
      setActionTaken('reject')
      setTimeout(() => {
        onReject()
      }, 1000)
    }
  }

  const getQualityBadge = (quality: string) => {
    switch (quality) {
      case 'high':
        return { label: 'High Quality', color: 'bg-secondary/10 text-secondary border-secondary/30' }
      case 'medium':
        return { label: 'Good Quality', color: 'bg-primary/10 text-primary border-primary/30' }
      case 'low':
        return { label: 'Needs Work', color: 'bg-destructive/10 text-destructive border-destructive/30' }
      default:
        return { label: 'Unknown', color: 'bg-muted/10 text-muted-foreground border-muted/30' }
    }
  }

  const qualityBadge = getQualityBadge(mergeRequest.quality)

  return (
    <div className="h-full flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border bg-card/50 backdrop-blur-sm flex items-center gap-3">
        <button
          onClick={onBack}
          className="p-2 hover:bg-muted rounded-lg transition-colors"
        >
          <ChevronLeft size={20} className="text-foreground" />
        </button>
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-foreground">{mergeRequest.title}</h2>
          <p className="text-xs text-muted-foreground">by {mergeRequest.author}</p>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
        {/* Info Cards */}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-3 bg-card border border-border rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Community Score</p>
            <p className="text-2xl font-bold text-primary">{mergeRequest.communityScore}%</p>
          </div>
          <div className="p-3 bg-card border border-border rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Community Votes</p>
            <p className="text-2xl font-bold text-secondary">{mergeRequest.communityVotes}</p>
          </div>
          <div className="p-3 bg-card border border-border rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Quality</p>
            <p className={`text-sm font-semibold ${qualityBadge.color}`}>{qualityBadge.label}</p>
          </div>
          <div className="p-3 bg-card border border-border rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Submitted</p>
            <p className="text-sm font-semibold text-foreground">{mergeRequest.submittedAt}</p>
          </div>
        </div>

        {/* Location */}
        <div>
          <p className="text-xs font-semibold text-foreground mb-2">Location</p>
          <p className="text-sm text-muted-foreground bg-card p-3 rounded-lg border border-border">
            {mergeRequest.chapterReference}
          </p>
        </div>

        {/* Content */}
        <div>
          <p className="text-xs font-semibold text-foreground mb-2">Proposed Content</p>
          <p className="text-sm text-foreground/80 leading-relaxed bg-card p-4 rounded-lg border border-border story-text">
            {mergeRequest.excerpt}
          </p>
        </div>

        {/* Comments Section */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <MessageCircle size={16} className="text-foreground" />
            <p className="text-xs font-semibold text-foreground">{mergeRequest.reviewComments} Community Comments</p>
          </div>
          <div className="space-y-2">
            {SAMPLE_COMMENTS.map((comment, idx) => (
              <div key={idx} className="p-3 bg-card border border-border rounded-lg">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-semibold text-foreground flex items-center gap-1">
                    <User size={12} />
                    {comment.author}
                  </p>
                  <p className="text-xs text-muted-foreground">{comment.timestamp}</p>
                </div>
                <p className="text-xs text-foreground/70 mb-2">{comment.text}</p>
                <p className="text-xs text-primary font-semibold">{comment.votes} helpful</p>
              </div>
            ))}
          </div>
        </div>

        {/* Rejection Form */}
        {showRejectForm && mergeRequest.status === 'pending' && (
          <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-lg space-y-3">
            <p className="text-xs font-semibold text-foreground">Why reject this submission?</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide constructive feedback for the author..."
              rows={3}
              className="w-full px-3 py-2 bg-card border border-border rounded-lg text-foreground text-xs placeholder-muted-foreground focus:border-destructive outline-none transition-colors resize-none"
              maxLength={500}
            />
            <p className="text-xs text-muted-foreground text-right">{rejectReason.length}/500</p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="px-4 py-4 border-t border-border bg-card/50 backdrop-blur-sm space-y-3">
        {actionTaken ? (
          <div className={`p-3 rounded-lg text-center text-sm font-semibold ${
            actionTaken === 'approve'
              ? 'bg-secondary/10 text-secondary'
              : 'bg-destructive/10 text-destructive'
          }`}>
            {actionTaken === 'approve' ? 'Merge request approved!' : 'Merge request rejected!'}
          </div>
        ) : mergeRequest.status === 'pending' ? (
          <>
            <div className="flex gap-2">
              {!showRejectForm ? (
                <>
                  <button
                    onClick={() => setShowRejectForm(true)}
                    className="flex-1 px-4 py-3 bg-muted hover:bg-muted/80 text-foreground rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    <X size={18} />
                    Reject
                  </button>
                  <button
                    onClick={handleApprove}
                    className="flex-1 px-4 py-3 bg-secondary hover:bg-secondary/90 text-secondary-foreground rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    <Check size={18} />
                    Approve
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setShowRejectForm(false)}
                    className="flex-1 px-4 py-2 bg-muted hover:bg-muted/80 text-foreground rounded-lg font-semibold transition-colors text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleReject}
                    disabled={!rejectReason.trim()}
                    className="flex-1 px-4 py-2 bg-destructive hover:bg-destructive/90 disabled:opacity-50 disabled:cursor-not-allowed text-destructive-foreground rounded-lg font-semibold transition-colors text-sm"
                  >
                    Confirm Rejection
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <div className={`p-3 rounded-lg text-center text-sm font-semibold ${
            mergeRequest.status === 'approved'
              ? 'bg-secondary/10 text-secondary'
              : 'bg-destructive/10 text-destructive'
          }`}>
            {mergeRequest.status === 'approved' ? 'Approved' : 'Rejected'}
          </div>
        )}
      </div>
    </div>
  )
}
