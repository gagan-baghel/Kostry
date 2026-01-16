/**
 * Color System - Semantic Color Palette
 * 
 * These are the semantic color tokens that should be used throughout the app.
 * They map to CSS custom properties defined in globals.css.
 */

import { colorPrimitives } from './tokens';

// =============================================================================
// CSS VARIABLE REFERENCES
// =============================================================================

/**
 * CSS variable references for use in components.
 * These correspond to the custom properties defined in globals.css.
 */
export const cssColors = {
    // Core semantic colors
    background: 'var(--background)',
    foreground: 'var(--foreground)',

    // Card surfaces
    card: 'var(--card)',
    cardForeground: 'var(--card-foreground)',

    // Popover surfaces
    popover: 'var(--popover)',
    popoverForeground: 'var(--popover-foreground)',

    // Primary brand color
    primary: 'var(--primary)',
    primaryForeground: 'var(--primary-foreground)',

    // Secondary color
    secondary: 'var(--secondary)',
    secondaryForeground: 'var(--secondary-foreground)',

    // Muted/subtle elements
    muted: 'var(--muted)',
    mutedForeground: 'var(--muted-foreground)',

    // Accent color (same as primary in current theme)
    accent: 'var(--accent)',
    accentForeground: 'var(--accent-foreground)',

    // Destructive actions
    destructive: 'var(--destructive)',
    destructiveForeground: 'var(--destructive-foreground)',

    // Borders and inputs
    border: 'var(--border)',
    input: 'var(--input)',
    ring: 'var(--ring)',

    // Chart colors
    chart1: 'var(--chart-1)',
    chart2: 'var(--chart-2)',
    chart3: 'var(--chart-3)',
    chart4: 'var(--chart-4)',
    chart5: 'var(--chart-5)',

    // Sidebar
    sidebar: 'var(--sidebar)',
    sidebarForeground: 'var(--sidebar-foreground)',
    sidebarPrimary: 'var(--sidebar-primary)',
    sidebarPrimaryForeground: 'var(--sidebar-primary-foreground)',
    sidebarAccent: 'var(--sidebar-accent)',
    sidebarAccentForeground: 'var(--sidebar-accent-foreground)',
    sidebarBorder: 'var(--sidebar-border)',
    sidebarRing: 'var(--sidebar-ring)',
} as const;

// =============================================================================
// RAW COLOR VALUES
// =============================================================================

/**
 * Raw color values for use in SVGs, canvas, or other contexts
 * where CSS variables are not supported.
 * 
 * IMPORTANT: Prefer cssColors above when possible. These are only for
 * contexts that can't use CSS variables (e.g., SVG fill/stroke attributes).
 */
export const rawColors = {
    // Brand
    primary: colorPrimitives.orange[500],      // #FF6B35
    primaryLight: colorPrimitives.orange[400], // #FF8647
    primaryDark: colorPrimitives.orange[600],  // #E55A2B

    // Backgrounds
    background: colorPrimitives.neutral[950],  // #000000
    backgroundAlt: colorPrimitives.neutral[900], // #0A0A0A
    card: colorPrimitives.neutral[800],        // #16181C

    // Text
    foreground: colorPrimitives.neutral[100],  // #E7E9EA
    foregroundMuted: colorPrimitives.neutral[400], // #71767B
    foregroundSubtle: colorPrimitives.neutral[300], // #A0A4A8

    // Borders
    border: colorPrimitives.neutral[600],      // #2F3336
    borderSubtle: colorPrimitives.neutral[700], // #1D1F23

    // Chart/Graph colors
    chart: {
        primary: colorPrimitives.orange[500],    // #FF6B35
        blue: colorPrimitives.blue[500],         // #1D9BF0
        green: colorPrimitives.green[500],       // #00BA7C
        pink: colorPrimitives.pink[500],         // #F91880
        yellow: colorPrimitives.yellow[500],     // #FFD400
        cyan: colorPrimitives.cyan[400],         // #4FC3F7
        lime: colorPrimitives.lime[400],         // #C0CA55
    },

    // Node states (for story graph)
    node: {
        current: colorPrimitives.orange[500],    // #FF6B35
        active: colorPrimitives.cyan[400],       // #4FC3F7
        default: colorPrimitives.lime[400],      // #C0CA55
        text: colorPrimitives.neutral[50],       // #F5F5F7
        textMuted: colorPrimitives.neutral[200], // #b0b0b8 equivalent
    },

    // Semantic
    destructive: colorPrimitives.red[500],     // #F4212E
    success: colorPrimitives.green[500],       // #00BA7C
    warning: colorPrimitives.amber[500],       // #F59E0B
} as const;

// =============================================================================
// OPACITY HELPERS
// =============================================================================

/**
 * Helper to apply opacity to colors.
 * Usage: withOpacity(rawColors.foreground, 0.6)
 */
export function withOpacity(color: string, opacity: number): string {
    // Handle hex colors
    if (color.startsWith('#')) {
        const hex = color.replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    }
    return color;
}
