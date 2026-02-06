/**
 * Branding Configuration
 * 
 * Centralized branding assets and metadata for the application.
 */

// =============================================================================
// APP METADATA
// =============================================================================

export const appMetadata = {
    /** Application name */
    name: 'Kostry',

    /** Full application title */
    title: 'Kostry - Collaborative Storytelling',

    /** Application tagline */
    tagline: 'Where every reader becomes a co-author',

    /** Application description */
    description: 'Where every reader becomes a co-author. Create, branch, and explore stories together.',
} as const;

// =============================================================================
// THEME METADATA
// =============================================================================

/**
 * Theme configuration for viewport and system preferences
 */
export const themeMetadata = {
    /** Theme color for browser chrome (mobile address bar, etc.) */
    themeColor: '#000000',

    /** Default color scheme */
    colorScheme: 'dark' as const,

    /** Background color for app manifest */
    backgroundColor: '#000000',
} as const;
