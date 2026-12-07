import { QueryClient } from '@tanstack/react-query';

/**
 * Shared React Query client singleton used by App and non-hook API modules (e.g. POS mutations).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});
