'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** The tab underline used across the app's tab bars. */
export const TAB_UNDERLINE =
    'absolute bottom-0 left-1/2 -translate-x-1/2 w-12 sm:w-14 h-1 rounded-full bg-primary shadow-[0_0_14px_rgb(255_107_53/0.55)]';

// Where each group's indicator last sat, and when. Only a hand-off within the
// same commit animates; a stale position (say, from before you left the page)
// is ignored, so returning to a page never flies the indicator in from nowhere.
const lastSeen = new Map<string, { rect: DOMRect; at: number }>();
const HANDOFF_MS = 250;

const EXPO_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// The spring lives in globals.css; WAAPI needs the literal curve, not var().
const spring = () => getComputedStyle(document.documentElement).getPropertyValue('--ease-spring').trim() || EXPO_OUT;

function play(el: HTMLElement, keyframes: Keyframe[], duration: number, easing: string) {
    try {
        el.animate(keyframes, { duration, easing });
    } catch {
        // A browser without linear() easing rejects the curve; use a plain one.
        el.animate(keyframes, { duration, easing: EXPO_OUT });
    }
}

interface GlideProps {
    /** Indicators that share a group hand off to each other. */
    group: string;
    /** Stretch along the direction of travel mid-flight, like a drop of ink. */
    stretch?: boolean;
    className?: string;
}

/**
 * An active-state indicator (tab underline, nav pill) that glides from the
 * previously active item instead of jumping to the new one. Render it inside
 * the active item only: it is server-rendered in place, and on the client the
 * newly mounted one animates from where the old one was (FLIP).
 */
export function Glide({ group, stretch = false, className }: GlideProps) {
    const ref = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const prev = lastSeen.get(group);

        // A hidden duplicate (the signed-in/out variants rendered side by side
        // while the session check runs) has no box; it neither leads nor follows.
        if (prev && rect.width && performance.now() - prev.at < HANDOFF_MS && !reducedMotion()) {
            const dx = prev.rect.left - rect.left;
            const dy = prev.rect.top - rect.top;
            if (Math.abs(dx) + Math.abs(dy) > 1) {
                const horizontal = Math.abs(dx) >= Math.abs(dy);
                const s = stretch
                    ? 1 + Math.min(Math.abs(horizontal ? dx : dy) / (horizontal ? rect.width : rect.height), 4) * 0.3
                    : 1;
                const scale = horizontal ? `scale(${s}, 1)` : `scale(1, ${s})`;
                play(
                    el,
                    [
                        { transform: `translate(${dx}px, ${dy}px)` },
                        ...(stretch
                            ? [{ transform: `translate(${dx * 0.4}px, ${dy * 0.4}px) ${scale}`, offset: 0.35 }]
                            : []),
                        { transform: 'none' },
                    ],
                    480,
                    // Ease in, then land softly: the stretch reads mid-flight instead of snapping past.
                    stretch ? 'cubic-bezier(0.5, 0, 0.1, 1)' : spring(),
                );
            }
        }

        return () => {
            const last = el.getBoundingClientRect();
            if (last.width) lastSeen.set(group, { rect: last, at: performance.now() });
        };
    }, [group, stretch]);

    return <span ref={ref} aria-hidden="true" className={cn('pointer-events-none', className)} />;
}

/**
 * A number that rolls up when it grows and down when it shrinks, instead of
 * being swapped in place.
 */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
    const [state, setState] = useState({ value, dir: '' });
    if (state.value !== value) {
        setState({ value, dir: value > state.value ? 'roll-up' : 'roll-down' });
    }
    return (
        <span className={cn('inline-flex overflow-hidden tabular-nums', className)}>
            <span key={value} className={state.dir}>
                {value}
            </span>
        </span>
    );
}

/**
 * Wraps an icon and replays a pop + spark burst (globals.css `.burst`) each
 * time `count` goes up while `active`. Size follows the wrapper's font-size.
 */
export function Burst({
    count,
    active,
    className,
    children,
}: {
    count: number;
    active: boolean;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <span key={count} className={cn('inline-flex', active && count > 0 && 'burst', className)}>
            {children}
        </span>
    );
}
