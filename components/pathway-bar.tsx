'use client'

interface PathwayBarProps {
  currentIndex: number
  totalChapters: number
}

export function PathwayBar({ currentIndex, totalChapters }: PathwayBarProps) {
  const progress = ((currentIndex + 1) / totalChapters) * 100

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-300 rounded-full"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span className="text-xs font-semibold text-primary whitespace-nowrap">
        {currentIndex + 1}/{totalChapters}
      </span>
    </div>
  )
}
