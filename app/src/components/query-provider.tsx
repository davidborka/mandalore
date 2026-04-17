'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

/**
 * Shared React Query client. We set relatively aggressive refetch defaults
 * because most of the UI observes rapidly-changing server state (active runs,
 * gate results, tokens consumed).
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Worker state changes by the second during active runs.
            staleTime: 3_000,
            refetchOnWindowFocus: true,
            retry: (failureCount, error) => {
              // Don't retry on 4xx (bad request, not-found, etc.).
              const err = error as { status?: number } | undefined;
              if (err?.status && err.status >= 400 && err.status < 500) {
                return false;
              }
              return failureCount < 2;
            },
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
