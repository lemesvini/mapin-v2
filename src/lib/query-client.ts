import { QueryClient } from "@tanstack/react-query";

/**
 * App-wide query client. Used only by the timeline today (the map still goes
 * through PinsProvider). `staleTime` keeps reopening the timeline sheet snappy;
 * creating a pin explicitly invalidates ["timeline-pins"] to force a refresh.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});
