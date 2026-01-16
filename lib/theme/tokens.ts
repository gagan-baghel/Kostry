/**
 * Design Tokens - Primitive Values
 * 
 * This is the single source of truth for all design primitives.
 * Components should NOT use these values directly - use semantic tokens instead.
 */

// =============================================================================
// COLOR PRIMITIVES
// =============================================================================

export const colorPrimitives = {
    // Brand Orange Scale
    orange: {
        50: '#FFF4ED',
        100: '#FFE4D4',
        200: '#FFCBA8',
        300: '#FFAB71',
        400: '#FF8647',
        500: '#FF6B35', // Primary brand color
        600: '#E55A2B',
        700: '#BF4A24',
        800: '#993C1E',
        900: '#732E18',
    },

    // Neutral Scale (X/Twitter inspired)
    neutral: {
        0: '#FFFFFF',
        50: '#F5F5F7',
        100: '#E7E9EA',
        200: '#C4C7C9',
        300: '#A0A4A8',
        400: '#71767B',
        500: '#536471',
        600: '#2F3336',
        700: '#1D1F23',
        800: '#16181C',
        900: '#0A0A0A',
        950: '#000000',
    },

    // Semantic Colors
    blue: {
        500: '#1D9BF0',
        600: '#1A8CD8',
    },
    green: {
        500: '#00BA7C',
        600: '#00A06B',
    },
    red: {
        500: '#F4212E',
        600: '#DC1E28',
    },
    pink: {
        500: '#F91880',
    },
    yellow: {
        500: '#FFD400',
    },
    amber: {
        500: '#F59E0B',
    },
    cyan: {
        400: '#4FC3F7',
    },
    lime: {
        400: '#C0CA55',
    },
} as const;

// =============================================================================
// SPACING SCALE
// =============================================================================

export const spacing = {
    0: '0px',
    0.5: '2px',
    1: '4px',
    1.5: '6px',
    2: '8px',
    2.5: '10px',
    3: '12px',
    3.5: '14px',
    4: '16px',
    5: '20px',
    6: '24px',
    7: '28px',
    8: '32px',
    9: '36px',
    10: '40px',
    11: '44px',
    12: '48px',
    14: '56px',
    16: '64px',
    20: '80px',
    24: '96px',
    28: '112px',
    32: '128px',
} as const;

// =============================================================================
// BORDER RADIUS
// =============================================================================

export const borderRadius = {
    none: '0px',
    sm: '4px',    // --radius - 4px
    md: '6px',    // --radius - 2px  
    DEFAULT: '8px', // --radius (0.5rem)
    lg: '12px',   // --radius + 4px
    xl: '16px',
    '2xl': '24px',
    '3xl': '32px',
    full: '9999px',
} as const;

// =============================================================================
// SHADOWS
// =============================================================================

export const shadows = {
    none: 'none',
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    DEFAULT: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
    glow: {
        primary: '0 0 0 0 rgba(255, 107, 53, 0.7)',
        primaryHover: '0 0 0 8px rgba(255, 107, 53, 0)',
    },
} as const;

// =============================================================================
// TRANSITIONS
// =============================================================================

export const transitions = {
    duration: {
        fast: '150ms',
        DEFAULT: '200ms',
        slow: '300ms',
        slower: '500ms',
    },
    timing: {
        DEFAULT: 'cubic-bezier(0.4, 0, 0.2, 1)',
        linear: 'linear',
        in: 'cubic-bezier(0.4, 0, 1, 1)',
        out: 'cubic-bezier(0, 0, 0.2, 1)',
        inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    },
} as const;

// =============================================================================
// Z-INDEX SCALE
// =============================================================================

export const zIndex = {
    hide: -1,
    auto: 'auto',
    base: 0,
    docked: 10,
    dropdown: 1000,
    sticky: 1100,
    banner: 1200,
    overlay: 1300,
    modal: 1400,
    popover: 1500,
    skipLink: 1600,
    toast: 1700,
    tooltip: 1800,
} as const;
