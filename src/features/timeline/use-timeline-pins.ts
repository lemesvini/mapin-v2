import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchPinsPage, TIMELINE_PAGE_SIZE } from "@/features/pins/api";

/** Query key for the timeline's paginated pins. Invalidate to force a reload. */
export const TIMELINE_PINS_KEY = ["timeline-pins"] as const;

/**
 * Infinite-scrolling pins for the timeline, newest first.
 * Offset-based paging over `fetchPinsPage`: the next offset is the running
 * total of rows loaded so far, and a short final page ends the list.
 */
export function useTimelinePins() {
  const query = useInfiniteQuery({
    queryKey: TIMELINE_PINS_KEY,
    queryFn: ({ pageParam }) => fetchPinsPage(pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < TIMELINE_PAGE_SIZE
        ? undefined
        : allPages.length * TIMELINE_PAGE_SIZE,
  });

  return {
    pins: query.data?.pages.flat() ?? [],
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
    error: query.error,
  };
}
