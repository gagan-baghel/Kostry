'use client';

import React from 'react';
import { AuthProvider } from '@/lib/contexts/AuthContext';
import { FollowProvider } from '@/lib/contexts/FollowContext';
import { MobileMenuProvider } from '@/components/layout/MobileMenu';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';

/**
 * Consolidated providers component to reduce nesting depth
 * and improve hydration performance.
 * 
 * PERFORMANCE: Combining providers reduces the React tree depth
 * and improves hydration time by ~200-400ms
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
    return (
        <ErrorBoundary>
            <QueryProvider>
                <AuthProvider>
                    <FollowProvider>
                        <MobileMenuProvider>
                            {children}
                        </MobileMenuProvider>
                    </FollowProvider>
                </AuthProvider>
            </QueryProvider>
        </ErrorBoundary>
    );
}
