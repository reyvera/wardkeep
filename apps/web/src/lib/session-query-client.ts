import { QueryClient } from '@tanstack/react-query';

export function createSessionQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30000 },
      // Attempt once, even offline. A deferred mutation would read the
      // current API token when connectivity returns.
      mutations: { networkMode: 'always', retry: false },
    },
  });
}
