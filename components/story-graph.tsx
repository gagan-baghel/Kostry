'use client'

import { useState } from 'react'
import { X, ZoomIn, ZoomOut } from 'lucide-react'

interface GraphNode {
  id: string
  chapterId: string
  chapterNumber: number
  title: string
  x: number
  y: number
  branchLevel: number
}

interface GraphEdge {
  from: string
  to: string
  label: string
}

// Sample story graph structure
const STORY_GRAPH_NODES: GraphNode[] = [
  { id: 'n1', chapterId: 'ch1', chapterNumber: 1, title: 'The Beginning', x: 50, y: 50, branchLevel: 0 },
  { id: 'n2', chapterId: 'ch2', chapterNumber: 2, title: 'First Footsteps', x: 50, y: 150, branchLevel: 0 },
  // Branch 1A
  { id: 'n3a', chapterId: 'ch3a', chapterNumber: 3, title: 'Sanctuary', x: 20, y: 250, branchLevel: 1 },
  { id: 'n4a', chapterId: 'ch4a', chapterNumber: 4, title: 'Reunion', x: 20, y: 350, branchLevel: 1 },
  // Branch 1B
  { id: 'n3b', chapterId: 'ch3b', chapterNumber: 3, title: 'The Discovery', x: 50, y: 250, branchLevel: 1 },
  { id: 'n4b', chapterId: 'ch4b', chapterNumber: 4, title: 'Ancient Secrets', x: 50, y: 350, branchLevel: 1 },
  // Branch 1C
  { id: 'n3c', chapterId: 'ch3c', chapterNumber: 3, title: 'The Signal', x: 80, y: 250, branchLevel: 1 },
  { id: 'n4c', chapterId: 'ch4c', chapterNumber: 4, title: 'Contact', x: 80, y: 350, branchLevel: 1 },
]

const STORY_GRAPH_EDGES: GraphEdge[] = [
  { from: 'n1', to: 'n2', label: '' },
  { from: 'n2', to: 'n3a', label: 'Run' },
  { from: 'n2', to: 'n3b', label: 'Investigate' },
  { from: 'n2', to: 'n3c', label: 'Signal AI' },
  { from: 'n3a', to: 'n4a', label: '' },
  { from: 'n3b', to: 'n4b', label: '' },
  { from: 'n3c', to: 'n4c', label: '' },
]

interface StoryGraphProps {
  onClose: () => void
  onSelectChapter: (chapterId: string) => void
  currentChapterId?: string
}

export function StoryGraph({ onClose, onSelectChapter, currentChapterId }: StoryGraphProps) {
  const [zoom, setZoom] = useState(1)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)

  const handleZoom = (direction: 'in' | 'out') => {
    setZoom(prev => {
      if (direction === 'in') {
        return Math.min(prev + 0.2, 2)
      } else {
        return Math.max(prev - 0.2, 0.5)
      }
    })
  }

  const handleNodeClick = (nodeId: string, chapterId: string) => {
    setSelectedNodeId(nodeId)
    onSelectChapter(chapterId)
  }

  const viewBoxWidth = 100 * (1 / zoom)
  const viewBoxHeight = 400 * (1 / zoom)

  return (
    <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 flex flex-col">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border flex items-center justify-between bg-card/50">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Story Graph</h2>
          <p className="text-xs text-muted-foreground mt-1">Explore all narrative branches</p>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-muted rounded-lg transition-colors"
        >
          <X size={20} className="text-foreground" />
        </button>
      </div>

      {/* Graph Container */}
      <div className="flex-1 overflow-auto bg-background/50">
        <svg
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          className="w-full h-full min-w-full min-h-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <marker
              id="arrowhead"
              markerWidth="10"
              markerHeight="10"
              refX="9"
              refY="3"
              orient="auto"
            >
              <polygon points="0 0, 10 3, 0 6" fill="#FF6B35" opacity="0.5" />
            </marker>
          </defs>

          {/* Draw edges */}
          {STORY_GRAPH_EDGES.map((edge, idx) => {
            const fromNode = STORY_GRAPH_NODES.find(n => n.id === edge.from)
            const toNode = STORY_GRAPH_NODES.find(n => n.id === edge.to)
            if (!fromNode || !toNode) return null

            return (
              <g key={`edge-${idx}`}>
                <line
                  x1={fromNode.x}
                  y1={fromNode.y + 8}
                  x2={toNode.x}
                  y2={toNode.y - 8}
                  stroke="#FF6B35"
                  strokeWidth="1.5"
                  opacity="0.3"
                  markerEnd="url(#arrowhead)"
                />
                {edge.label && (
                  <text
                    x={(fromNode.x + toNode.x) / 2}
                    y={(fromNode.y + toNode.y) / 2}
                    textAnchor="middle"
                    fontSize="8"
                    fill="#b0b0b8"
                    className="pointer-events-none"
                  >
                    {edge.label}
                  </text>
                )}
              </g>
            )
          })}

          {/* Draw nodes */}
          {STORY_GRAPH_NODES.map(node => (
            <g
              key={node.id}
              onClick={() => handleNodeClick(node.id, node.chapterId)}
              className="cursor-pointer"
            >
              {/* Node circle */}
              <circle
                cx={node.x}
                cy={node.y}
                r="8"
                fill={
                  selectedNodeId === node.id
                    ? '#FF6B35'
                    : node.branchLevel === 0
                    ? '#4FC3F7'
                    : '#C0CA55'
                }
                opacity={selectedNodeId === node.id ? 1 : 0.7}
                className="transition-all hover:opacity-100"
              />

              {/* Highlight ring for selected */}
              {selectedNodeId === node.id && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="12"
                  fill="none"
                  stroke="#FF6B35"
                  strokeWidth="1.5"
                  opacity="0.3"
                  className="animate-pulse"
                />
              )}

              {/* Node label */}
              <text
                x={node.x}
                y={node.y + 16}
                textAnchor="middle"
                fontSize="7"
                fill="#F5F5F7"
                className="pointer-events-none font-semibold"
              >
                Ch {node.chapterNumber}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Controls */}
      <div className="px-4 py-4 border-t border-border bg-card/50 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleZoom('out')}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
          >
            <ZoomOut size={18} className="text-foreground" />
          </button>
          <span className="text-xs text-muted-foreground w-12 text-center">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => handleZoom('in')}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
          >
            <ZoomIn size={18} className="text-foreground" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Blue = Main path • Green = Branches • Orange = Selected
        </p>
      </div>
    </div>
  )
}
