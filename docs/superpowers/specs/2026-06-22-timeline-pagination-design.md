# Timeline Pagination with TanStack Query — Design

**Date:** 2026-06-22
**Status:** Approved (design), pending implementation plan

## Problem

The timeline screen ([src/app/(modals)/timeline.tsx](../../../src/app/(modals)/timeline.tsx))
is laggy and has no pagination. Root causes:

1. **No pagination.** `fetchPins()` ([src/features/pins/api.ts](../../../src/features/pins/api.ts))
   runs `.select("*").order("created_at", desc)` with no `.range()`/`.limit()` —
   it downloads the entire `pins` table on load. (`fetchLikeCounts()` /
   `fetchCommentCounts()` similarly pull every row and tally in JS, but those
   are a map concern and out of scope here.)
2. **Re-render churn.** The shared `PinsProvider` rebuilds the whole `pins`
   array on every realtime like/comment echo, and `TimelinePinCard` is not
   memoized — so the FlatList re-renders every row on each count update.

The timeline card renders only author/date/text/optional image — it does **not**
display like or comment counts. So the timeline needs only the paginated pins;
no count-fetching is required.

## Decisions (from brainstorming)

- **Engine:** Add TanStack Query (`@tanstack/react-query` v5, React-19 compatible)
  and use `useInfiniteQuery`. Supabase itself has no "infinite query" — its
  pagination primitive is `.range(from, to)`; infinite scroll is built on top.
- **Scope:** **Hybrid / timeline-only.** `PinsProvider` stays as-is for the map,
  likes, comments, and realtime. TanStack Query is used only by the timeline.
- **Freshness:** Refetch page 1 on open (modal mounts fresh) + after creating a
  pin (invalidate) + pull-to-refresh. **No** live realtime prepend on the timeline.

## Architecture & blast radius

```
MapStyleProvider
  SelectedPinProvider
    QueryClientProvider          <- NEW (wraps existing tree)
      PinsProvider               <- unchanged (map markers, likes, realtime)
        Stack ...
          timeline screen        <- uses useTimelinePins() instead of usePins()
```

Files changed:

- **New:** `src/lib/query-client.ts` — shared `QueryClient`.
- **New:** `src/features/timeline/use-timeline-pins.ts` — the infinite-query hook.
- **Edit (additive):** `src/features/pins/api.ts` — add `fetchPinsPage(offset)`;
  leave `fetchPins()` untouched (the provider still uses it).
- **Edit:** `src/app/_layout.tsx` — mount `QueryClientProvider`.
- **Edit:** `src/app/(modals)/timeline.tsx` — consume the new hook + FlatList tuning.
- **Edit (one line):** `src/app/(modals)/new-pin.tsx` — invalidate `["timeline-pins"]`
  after its existing `refetch()`.

The map (`index.tsx`) and `map-pin-card.tsx` are **untouched**.

## Data layer — paginated fetch

Add to `src/features/pins/api.ts` (do not modify `fetchPins()`):

```ts
export const TIMELINE_PAGE_SIZE = 20;

/** One page of pins, newest first. `offset` is the 0-based row offset. */
export async function fetchPinsPage(offset: number): Promise<Pin[]> {
  const { data, error } = await supabase
    .from("pins")
    .select("*")
    .order("created_at", { ascending: false })
    .range(offset, offset + TIMELINE_PAGE_SIZE - 1);
  if (error) throw error;
  return (data as PinRow[]).map(mapPinRow);
}
```

**Paging model:** offset-based via `.range()` (the canonical Supabase +
`useInfiniteQuery` pattern). `pageParam` is the offset; `getNextPageParam`
returns `lastOffset + TIMELINE_PAGE_SIZE` only when the last page came back
full (a short page means end-of-list → `hasNextPage` becomes false).

**Known trade-off:** if a pin is inserted at the top while the user is mid-scroll,
a page boundary can repeat one row. Accepted because (a) we refetch page 1 on
create/open, and (b) the screen is short-lived. Keyset-on-`created_at` would
avoid this but adds compound-cursor complexity not justified here.

## `useTimelinePins()` hook

New file `src/features/timeline/use-timeline-pins.ts`:

```ts
import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchPinsPage, TIMELINE_PAGE_SIZE } from "@/features/pins/api";

export const TIMELINE_PINS_KEY = ["timeline-pins"] as const;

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
```

All paging math lives here; the screen stays declarative.

## Timeline component + FlatList performance

In `timeline.tsx`:

- Replace `usePins()` with `useTimelinePins()`. **Remove the client-side sort**
  (SQL already orders newest-first).
- `onEndReached={() => { if (hasNextPage && !isFetchingNextPage) fetchNextPage(); }}`
  with `onEndReachedThreshold={0.5}`.
- `ListFooterComponent`: small `ActivityIndicator` shown while `isFetchingNextPage`.
- Pull-to-refresh: `refreshing={isRefetching}` + `onRefresh={refetch}` (via
  FlatList's `refreshing`/`onRefresh` props or a `RefreshControl`).
- **Memoize the card:** wrap `TimelinePinCard` export in `React.memo`; define a
  stable `renderItem` and `keyExtractor` (module scope or `useCallback`). This
  removes the per-row re-render churn.
- Window tuning: `initialNumToRender={10}`, `windowSize={11}`,
  `removeClippedSubviews`. No `getItemLayout` (row height varies with optional
  image).
- Loading/empty/error states preserved (see below).

## Freshness integration

- **On open:** the timeline is a `formSheet` modal that mounts fresh each open,
  so the query runs on mount automatically.
- **After create:** `new-pin.tsx` already calls the provider's `refetch()` (for
  the map). Add immediately after it:
  ```ts
  queryClient.invalidateQueries({ queryKey: TIMELINE_PINS_KEY });
  ```
  so the timeline's page 1 reloads next time it's read. This is the only change
  outside timeline/layout/api.
- **Pull-to-refresh:** `refetch()` re-runs from page 1.

## Error handling

- **Initial load error** (`error && pins.length === 0`): centered message +
  "Tentar de novo" button calling `refetch()`.
- **Pagination error:** footer stops the spinner; `onEndReached` remains
  retryable on the next scroll. Log with the existing `console.warn("[timeline] …")`
  style.

## Testing / verification

No test runner is configured (lint only). Verification is manual on device:

1. Scroll past the first page boundary — more pins load, footer spinner appears
   then clears; no duplicate/skipped rows under normal use.
2. Reaching the end stops loading (`hasNextPage` false, no footer).
3. Pull-to-refresh reloads page 1.
4. Create a pin → reopen timeline → new pin is at the top.
5. Liking/commenting (on the map) no longer causes visible timeline row churn
   (card is memoized).

`getNextPageParam` is a small pure function, correct by inspection.

## Out of scope

- Paginating/aggregating the map's pins or the like/comment count queries.
- Migrating the rest of the data layer to TanStack Query.
- Live realtime prepend on the timeline.
