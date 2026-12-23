'use client';

import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useState } from 'react';
import { invalidateAfterWrite } from './invalidate-after-write';

/**
 * TanStack Query provider.
 * Creates a stable QueryClient per browser session.
 * DevTools only render in development.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => {
    const client: QueryClient = new QueryClient({
      // After any successful write, mark cached data out of date and refresh open summary
      // screens (Home, Overview, checklist), so nothing needs a page reload to catch up.
      mutationCache: new MutationCache({ onSuccess: () => invalidateAfterWrite(client) }),
      defaultOptions: {
        queries: {
          // The database is far from most users (Sydney), so every refetch costs 250 ms to
          // over 1 s. Treat data as fresh for 5 minutes and keep it in memory for 30, so going
          // back to a page renders from cache instead of waiting. Our own writes invalidate
          // the queries they touch, so this does not hide the user's changes.
          staleTime: 5 * 60 * 1000,
          gcTime: 30 * 60 * 1000,
          retry: 1,
          // Coming back to the tab after the data has gone stale (5 min) refreshes it.
          refetchOnWindowFocus: true,
          // The default ('online') pauses a request, with its button left spinning, whenever
          // the browser believes it is offline (sleep/wake, Wi-Fi or VPN switch, captive
          // portals), and nothing tells the person. Always try; a real failure shows an error.
          networkMode: 'always',
        },
        mutations: {
          retry: 0,
          networkMode: 'always',
        },
      },
    });
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === 'development' && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}
