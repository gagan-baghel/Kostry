'use client';

import React from 'react';
import { AuthProvider } from '@/lib/contexts/AuthContext';
import { FollowProvider } from '@/lib/contexts/FollowContext';
import { MobileMenuProvider } from '@/components/layout/MobileMenu';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ReportDialogProvider } from '@/components/reporting/ReportDialogProvider';

/** Every app-wide client provider, outermost first: auth, follows, menu, report dialog. */
export function AppProviders({ children }: { children: React.ReactNode }) {
    return (
        <ErrorBoundary>
            <AuthProvider>
                <FollowProvider>
                    <MobileMenuProvider>
                        <ReportDialogProvider>
                            {children}
                        </ReportDialogProvider>
                    </MobileMenuProvider>
                </FollowProvider>
            </AuthProvider>
        </ErrorBoundary>
    );
}
