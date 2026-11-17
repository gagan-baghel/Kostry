import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

// Kostry's signature: a story that forks. The main path (orange) climbs to the
// top right; reader-written alternates (violet) peel away from it. Lines draw
// in, each node pops as its line arrives, then light keeps travelling from the
// root out to the newest chapters. All CSS/SMIL: no JS, safe to server-render.

const MAIN = 'var(--primary)';
const ALT = 'rgb(var(--accent-fan-rgb))';

type Segment = { d: string; color: string; at: number };
const SEGMENTS: Segment[] = [
    { d: 'M24 236 C 90 236, 118 176, 176 168', color: MAIN, at: 0.15 },
    { d: 'M176 168 C 222 162, 236 104, 292 98', color: MAIN, at: 0.75 },
    { d: 'M176 168 C 226 176, 250 214, 306 216', color: ALT, at: 0.85 },
    { d: 'M292 98 C 338 94, 356 52, 412 46', color: MAIN, at: 1.35 },
    { d: 'M292 98 C 340 102, 360 138, 420 140', color: ALT, at: 1.45 },
    { d: 'M306 216 C 350 218, 372 250, 430 252', color: ALT, at: 1.5 },
];

// Branch points and chapter ends; `leaf` ones keep pinging: the story is still being written.
const NODES = [
    { x: 176, y: 168, color: MAIN, at: 0.8 },
    { x: 292, y: 98, color: MAIN, at: 1.4 },
    { x: 306, y: 216, color: ALT, at: 1.5 },
    { x: 412, y: 46, color: MAIN, at: 2.0, leaf: true },
    { x: 420, y: 140, color: ALT, at: 2.1, leaf: true },
    { x: 430, y: 252, color: ALT, at: 2.15, leaf: true },
];

// Unwritten futures: faint dashes running off the edge.
const FUTURES = [
    'M412 46 C 436 43, 452 34, 480 30',
    'M420 140 C 444 140, 458 132, 480 130',
    'M430 252 C 450 253, 462 246, 480 244',
];

// Whole root-to-leaf routes for the travelling light.
const ROUTES = [
    {
        d: 'M24 236 C 90 236, 118 176, 176 168 C 222 162, 236 104, 292 98 C 338 94, 356 52, 412 46',
        color: MAIN,
        begin: 2.3,
        dur: 3.8,
    },
    {
        d: 'M24 236 C 90 236, 118 176, 176 168 C 226 176, 250 214, 306 216 C 350 218, 372 250, 430 252',
        color: ALT,
        begin: 3.6,
        dur: 4.4,
    },
    {
        d: 'M24 236 C 90 236, 118 176, 176 168 C 222 162, 236 104, 292 98 C 340 102, 360 138, 420 140',
        color: ALT,
        begin: 5.0,
        dur: 4.1,
    },
];

const at = (seconds: number, extra?: CSSProperties) => ({ '--at': `${seconds}s`, ...extra }) as CSSProperties;

export function BranchArt({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 480 280"
            fill="none"
            aria-hidden="true"
            focusable="false"
            className={cn(
                'pointer-events-none overflow-visible drop-shadow-[0_0_14px_rgb(255_107_53/0.25)]',
                className,
            )}
        >
            {/* Soft under-glow, then the crisp line on top. */}
            {SEGMENTS.map((s) => (
                <g key={s.d} stroke={s.color} strokeLinecap="round">
                    <path
                        d={s.d}
                        pathLength={1}
                        strokeWidth={7}
                        strokeOpacity={0.16}
                        className="branch-path"
                        style={at(s.at, { '--dur': '0.7s' } as CSSProperties)}
                    />
                    <path
                        d={s.d}
                        pathLength={1}
                        strokeWidth={1.75}
                        className="branch-path"
                        style={at(s.at, { '--dur': '0.7s' } as CSSProperties)}
                    />
                </g>
            ))}

            {FUTURES.map((d, i) => (
                <path
                    key={d}
                    d={d}
                    stroke="var(--muted-foreground)"
                    strokeOpacity={0.45}
                    strokeWidth={1.25}
                    strokeDasharray="2 5"
                    strokeLinecap="round"
                    className="animate-fade"
                    style={{ animationDelay: `${2.2 + i * 0.1}s` }}
                />
            ))}

            <circle
                cx={24}
                cy={236}
                r={3.5}
                fill="var(--foreground)"
                fillOpacity={0.7}
                className="branch-node"
                style={at(0.05)}
            />

            {NODES.map((n) => (
                <g key={`${n.x}-${n.y}`}>
                    {n.leaf && (
                        <circle
                            cx={n.x}
                            cy={n.y}
                            r={5}
                            stroke={n.color}
                            strokeWidth={1.5}
                            className="branch-ping"
                            style={at(n.at + 0.4)}
                        />
                    )}
                    <circle
                        cx={n.x}
                        cy={n.y}
                        r={10}
                        fill={n.color}
                        fillOpacity={0.14}
                        className="branch-node"
                        style={at(n.at)}
                    />
                    <circle
                        cx={n.x}
                        cy={n.y}
                        r={4.5}
                        fill={n.color}
                        stroke="var(--background)"
                        strokeWidth={2}
                        className="branch-node"
                        style={at(n.at)}
                    />
                </g>
            ))}

            {ROUTES.map((r) => (
                <g key={r.d} className="branch-spark" opacity={0}>
                    <circle r={8} fill={r.color} fillOpacity={0.22} />
                    <circle r={2.4} fill="#fff" />
                    <animateMotion
                        path={r.d}
                        dur={`${r.dur}s`}
                        begin={`${r.begin}s`}
                        repeatCount="indefinite"
                        calcMode="spline"
                        keyPoints="0;1"
                        keyTimes="0;1"
                        keySplines="0.45 0 0.35 1"
                    />
                    <animate
                        attributeName="opacity"
                        values="0;1;1;0"
                        keyTimes="0;0.08;0.82;1"
                        dur={`${r.dur}s`}
                        begin={`${r.begin}s`}
                        repeatCount="indefinite"
                    />
                </g>
            ))}
        </svg>
    );
}

/** A dashed outline that slowly marches: a path nobody has written yet. */
export function MarchingBorder({ radius = 16, className }: { radius?: number; className?: string }) {
    return (
        <svg
            aria-hidden="true"
            className={cn('pointer-events-none absolute inset-0 h-full w-full overflow-visible', className)}
        >
            <rect
                width="100%"
                height="100%"
                rx={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={1}
                strokeDasharray="6 10"
                className="march"
            />
        </svg>
    );
}

/**
 * Counts up to `value` on first paint. The animated digits are decoration; the
 * real number stays in the DOM for screen readers and crawlers.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
    return (
        <>
            <span
                aria-hidden="true"
                className={cn('count-up tabular-nums', className)}
                style={{ '--to': Math.round(value) || 0 } as CSSProperties}
            />
            <span className="sr-only">{value}</span>
        </>
    );
}
