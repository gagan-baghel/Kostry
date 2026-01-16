'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode, useState } from 'react';

// Create a client with optimized defaults
function makeQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: {
                // Stale-while-revalidate strategy
                staleTime: 60 * 1000, // 1 minute
                gcTime: 5 * 60 * 1000, // 5 minutes (formerly cacheTime)

                // Retry configuration
                retry: (failureCount, error: unknown) => {
                    // Don't retry on 4xx errors
                    if (error && typeof error === 'object' && 'status' in error) {
                        const status = (error as { status: number }).status;
                        if (status >= 400 && status < 500) return false;
                    }
                    // Retry up to 2 times for other errors
                    return failureCount < 2;
                },
                retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),

                // Refetch configuration
                refetchOnWindowFocus: false, // Don't refetch on window focus (can be annoying)
                refetchOnReconnect: true, // Refetch when reconnecting
                refetchOnMount: true, // Refetch when component mounts
            },
            mutations: {
                // Retry mutations once
                retry: 1,
                retryDelay: 1000,
            },
        },
    });
}

let browserQueryClient: QueryClient | undefined = undefined;

function getQueryClient() {
    if (typeof window === 'undefined') {
        // Server: always make a new query client
        return makeQueryClient();
    } else {
        // Browser: make a new query client if we don't already have one
        if (!browserQueryClient) browserQueryClient = makeQueryClient();
        return browserQueryClient;
    }
}

export function QueryProvider({ children }: { children: ReactNode }) {
    // NOTE: Avoid useState when initializing the query client if you don't
    // have a suspense boundary between this and the code that may suspend.
    // Otherwise, React will throw away the client on the initial render if it
    // suspends and there is no boundary
    const queryClient = getQueryClient();

    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}
