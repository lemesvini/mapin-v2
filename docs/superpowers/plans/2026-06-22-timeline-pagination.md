# Timeline Pagination Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the timeline screen smooth by adding TanStack Query `useInfiniteQuery` pagination (20 pins/page) and removing per-row re-render churn, without touching the map's data flow.

**Architecture:** Add TanStack Query alongside the existing `PinsProvider` (hybrid). The provider keeps feeding the map all markers, likes, comments, and realtime. A new `useTimelinePins()` hook (built on `useInfiniteQuery` over Supabase `.range()`) powers only the timeline. The timeline's card is memoized and the list is window-tuned.

**Tech Stack:** Expo 56, React Native 0.85.3, React 19.2.3, `@tanstack/react-query` v5, `@supabase/supabase-js`.

## Global Constraints

- **Expo docs:** Per `AGENTS.md`, read the versioned docs at https://docs.expo.dev/versions/v56.0.0/ before writing Expo-API code. (This plan touches no new Expo native APIs — only JS/React — so this is a sanity check, not a blocker.)
- **Pinned versions:** All `expo-*` deps are pinned to `~56.x`. Do not bump them. Install new deps with `npx expo install` so version resolution respects Expo 56 / React 19.
- **Path alias:** `@/` maps to `src/` (configured in `tsconfig.json`). Use it in imports.
- **No test runner:** the project has only `expo lint` and TypeScript — there is **no** unit-test framework, and the spec scoped one out. Each task's automated gate is `npx tsc --noEmit` + `npm run lint`; behavior is verified manually on device. This is a deliberate adaptation of the usual write-failing-test-first cycle, because standing up a RN test harness is out of scope for this work.
- **Hybrid scope:** Do NOT change how the map (`index.tsx`), `map-pin-card.tsx`, or the `PinsProvider`'s fetching work. `fetchPins()` stays as-is.
- **Page size:** 20 pins per page.
- **Query key:** `["timeline-pins"]`, exported as `TIMELINE_PINS_KEY`.

---

## File Structure

- **Create** `src/lib/query-client.ts` — the shared `QueryClient` singleton.
- **Create** `src/features/timeline/use-timeline-pins.ts` — the `useInfiniteQuery` hook + `TIMELINE_PINS_KEY`.
- **Modify** `src/features/pins/api.ts` — add `TIMELINE_PAGE_SIZE` + `fetchPinsPage(offset)` (additive; `fetchPins()` untouched).
- **Modify** `src/app/_layout.tsx` — mount `QueryClientProvider`.
- **Modify** `src/app/(modals)/timeline.tsx` — consume `useTimelinePins()`, infinite scroll, pull-to-refresh, error state, window tuning.
- **Modify** `src/features/timeline/components/timeline-pin-card.tsx` — wrap export in `React.memo`.
- **Modify** `src/app/(modals)/new-pin.tsx` — invalidate `TIMELINE_PINS_KEY` after creating a pin.

---

### Task 1: Add TanStack Query and mount the provider

**Files:**
- Create: `src/lib/query-client.ts`
- Modify: `src/app/_layout.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: `queryClient` (a configured `QueryClient` instance) exported from `@/lib/query-client`; a `QueryClientProvider` wrapping the app tree so any descendant can use TanStack Query hooks.

- [ ] **Step 1: Install the dependency**

Run:
```bash
npx expo install @tanstack/react-query
```
Expected: `@tanstack/react-query` (v5.x) added to `package.json` dependencies. Confirm with:
```bash
node -e "console.log(require('./package.json').dependencies['@tanstack/react-query'])"
```
Expected: a `^5.` version string is printed.

- [ ] **Step 2: Create the shared QueryClient**

Create `src/lib/query-client.ts`:
```ts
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
```

- [ ] **Step 3: Mount QueryClientProvider in the root layout**

Modify `src/app/_layout.tsx`. Add the imports near the existing imports:
```ts
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
```

Wrap the existing tree so `QueryClientProvider` sits just inside `SelectedPinProvider` and around `PinsProvider`. The return becomes:
```tsx
  return (
    <MapStyleProvider>
      <SelectedPinProvider>
        <QueryClientProvider client={queryClient}>
          <PinsProvider>
            <Stack>
              {/* ...all existing <Stack.*> children unchanged... */}
            </Stack>
          </PinsProvider>
        </QueryClientProvider>
      </SelectedPinProvider>
    </MapStyleProvider>
  );
```
Leave every `<Stack.Header>` / `<Stack.Screen>` child exactly as it is — only the two wrapper lines are added.

- [ ] **Step 4: Typecheck and lint**

Run:
```bash
npx tsc --noEmit && npm run lint
```
Expected: no type errors; lint passes (no errors introduced by these files).

- [ ] **Step 5: Verify the app still boots**

Run `npm run ios` (or reload an already-running dev build). Expected: the app launches to the map exactly as before — no behavior change yet, no red screen.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/query-client.ts src/app/_layout.tsx
git commit -m "feat: add TanStack Query client and provider"
```
(If the lockfile is named differently, e.g. `bun.lock`/`yarn.lock`, stage that instead.)

---

### Task 2: Add the paginated `fetchPinsPage` query

**Files:**
- Modify: `src/features/pins/api.ts`

**Interfaces:**
- Consumes: existing `supabase` client, `PinRow`, `mapPinRow`, `Pin` (already imported in `api.ts`).
- Produces:
  - `export const TIMELINE_PAGE_SIZE = 20;`
  - `export async function fetchPinsPage(offset: number): Promise<Pin[]>` — returns one page of pins newest-first starting at the 0-based row `offset`.

- [ ] **Step 1: Add the page-size constant and paginated fetcher**

In `src/features/pins/api.ts`, immediately after the existing `fetchPins()` function (around line 37), add:
```ts
/** Page size for the timeline's infinite scroll. */
export const TIMELINE_PAGE_SIZE = 20;

/**
 * One page of pins, newest first. `offset` is the 0-based row offset.
 * Uses Supabase's `.range()` — the building block for `useInfiniteQuery`.
 * A returned page shorter than TIMELINE_PAGE_SIZE means end-of-list.
 */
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
Do **not** modify `fetchPins()` — the provider still uses it.

- [ ] **Step 2: Typecheck**

Run:
```bash
npx tsc --noEmit
```
Expected: no type errors. (`fetchPinsPage` returns `Promise<Pin[]>`; `.range` exists on the Supabase query builder.)

- [ ] **Step 3: Commit**

```bash
git add src/features/pins/api.ts
git commit -m "feat: add paginated fetchPinsPage query"
```

---

### Task 3: Create the `useTimelinePins` hook

**Files:**
- Create: `src/features/timeline/use-timeline-pins.ts`

**Interfaces:**
- Consumes: `fetchPinsPage`, `TIMELINE_PAGE_SIZE` from `@/features/pins/api` (Task 2); `useInfiniteQuery` from `@tanstack/react-query` (Task 1).
- Produces:
  - `export const TIMELINE_PINS_KEY = ["timeline-pins"] as const;`
  - `export function useTimelinePins()` returning `{ pins: Pin[]; isLoading: boolean; isRefetching: boolean; isFetchingNextPage: boolean; hasNextPage: boolean; fetchNextPage: () => Promise<unknown>; refetch: () => Promise<unknown>; error: unknown }`.

- [ ] **Step 1: Write the hook**

Create `src/features/timeline/use-timeline-pins.ts`:
```ts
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
```

Notes for the implementer:
- `getNextPageParam` returning `undefined` is what flips `hasNextPage` to `false`.
- `pageParam` is typed as `number` automatically from `initialPageParam: 0`.
- `query.data.pages.flat()` produces the merged list. The individual `Pin` objects keep stable references between renders, which is what makes the memoized card (Task 5) effective.

- [ ] **Step 2: Typecheck**

Run:
```bash
npx tsc --noEmit
```
Expected: no type errors.

- [ ] **Step 3: Commit**

```bash
git add src/features/timeline/use-timeline-pins.ts
git commit -m "feat: add useTimelinePins infinite-query hook"
```

---

### Task 4: Memoize the timeline card

**Files:**
- Modify: `src/features/timeline/components/timeline-pin-card.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: `TimelinePinCard` exported as a `React.memo`-wrapped component (same props `{ pin: Pin }`, same name). Default shallow prop comparison: a row re-renders only when its `pin` reference changes.

- [ ] **Step 1: Import `memo`**

In `src/features/timeline/components/timeline-pin-card.tsx`, add `memo` to the React import. The file currently imports only from `react-native`/`expo-*`; add at the top of the import block:
```ts
import { memo } from "react";
```

- [ ] **Step 2: Wrap the component export in `memo`**

Find the component declaration:
```ts
export function TimelinePinCard({ pin }: { pin: Pin }) {
```
Change it to:
```ts
export const TimelinePinCard = memo(function TimelinePinCard({ pin }: { pin: Pin }) {
```
Then find the **closing brace of that component function** (the `}` that ends the `return ( … );` block, immediately before the module-level `const styles = StyleSheet.create(...)` / helper definitions) and change that single `}` to:
```ts
});
```
Do not alter the `styles`, `formatDate`, `isImageUrl`, `linkLabel`, or any other helpers — only the component's opening line and its matching closing brace change.

- [ ] **Step 3: Typecheck and lint**

Run:
```bash
npx tsc --noEmit && npm run lint
```
Expected: no errors. (A common slip is forgetting the `)` in `});` — the typecheck will catch an unbalanced paren here.)

- [ ] **Step 4: Commit**

```bash
git add src/features/timeline/components/timeline-pin-card.tsx
git commit -m "perf: memoize TimelinePinCard"
```

---

### Task 5: Rewire the timeline screen to infinite scroll

**Files:**
- Modify: `src/app/(modals)/timeline.tsx` (full replacement)

**Interfaces:**
- Consumes: `useTimelinePins`, `TIMELINE_PINS_KEY` (Task 3); `TimelinePinCard` (Task 4); existing `useSelectedPin`, `Pin` type, `expo-router`.
- Produces: the timeline screen — paginated FlatList with `onEndReached`, footer spinner, pull-to-refresh, and an initial-load error state.

- [ ] **Step 1: Replace the screen**

Replace the entire contents of `src/app/(modals)/timeline.tsx` with:
```tsx
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
  useColorScheme,
  type ListRenderItem,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback } from "react";
import { TimelinePinCard } from "@/features/timeline/components/timeline-pin-card";
import { useTimelinePins } from "@/features/timeline/use-timeline-pins";
import { useSelectedPin } from "@/features/map/selected-pin";
import type { Pin } from "@/features/pins/types";
import { Stack, router } from "expo-router";

export default function Timeline() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { selectPin } = useSelectedPin();
  const {
    pins,
    isLoading,
    isRefetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    error,
  } = useTimelinePins();

  const textColor = isDark ? "#fff" : "#000";
  const mutedColor = isDark ? "#98989F" : "#6C6C70";

  const renderItem = useCallback<ListRenderItem<Pin>>(
    ({ item }) => (
      <Pressable
        onPress={() => {
          selectPin(item.id);
          router.back();
        }}
      >
        <TimelinePinCard pin={item} />
      </Pressable>
    ),
    [selectPin],
  );

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <>
      <Stack.Title style={{ color: textColor }}>Pins</Stack.Title>
      {isLoading ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator />
        </View>
      ) : error && pins.length === 0 ? (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <Text style={{ color: mutedColor, fontSize: 15 }}>
            Não foi possível carregar os pins.
          </Text>
          <Pressable onPress={() => refetch()} hitSlop={8}>
            <Text
              style={{ color: "#ff7c7c", fontSize: 15, fontWeight: "600" }}
            >
              Tentar de novo
            </Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={pins}
          keyExtractor={(pin) => pin.id}
          renderItem={renderItem}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.5}
          refreshing={isRefetching}
          onRefresh={refetch}
          initialNumToRender={10}
          windowSize={11}
          removeClippedSubviews
          ListEmptyComponent={
            <View style={{ paddingTop: 48, alignItems: "center" }}>
              <Text style={{ color: mutedColor, fontSize: 15 }}>
                Nenhum pin ainda.
              </Text>
            </View>
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <View style={{ paddingVertical: 20 }}>
                <ActivityIndicator />
              </View>
            ) : null
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 16,
            paddingTop: insets.top,
          }}
        />
      )}
    </>
  );
}
```

Notes:
- The client-side `.sort()` and `useMemo` are gone — SQL orders newest-first.
- `usePins()` is no longer imported here.
- `onRefresh={refetch}` / `onPress={() => refetch()}`: `refetch` returns a promise; passing it where `() => void` is expected is valid TypeScript.

- [ ] **Step 2: Typecheck and lint**

Run:
```bash
npx tsc --noEmit && npm run lint
```
Expected: no errors.

- [ ] **Step 3: Manual verification on device**

Run `npm run ios` (or reload). With the map up, open the **Pins** timeline sheet and verify:
1. The list loads quickly and shows the newest pins.
2. Scrolling to the bottom loads more — a small spinner appears in the footer, then more rows append. No duplicated or skipped rows under normal scrolling.
3. When you reach the true end, the footer spinner stops and no further loads fire.
4. Pull down to refresh — the list reloads from the top.
5. (If the table is empty) the "Nenhum pin ainda." empty state shows.

Expected: smooth scrolling with no visible stutter as pages load.

- [ ] **Step 4: Commit**

```bash
git add "src/app/(modals)/timeline.tsx"
git commit -m "feat: paginate timeline with useInfiniteQuery"
```

---

### Task 6: Refresh the timeline after creating a pin

**Files:**
- Modify: `src/app/(modals)/new-pin.tsx`

**Interfaces:**
- Consumes: `queryClient` from `@/lib/query-client` (Task 1); `TIMELINE_PINS_KEY` from `@/features/timeline/use-timeline-pins` (Task 3).
- Produces: after a successful create, the timeline's cached pages are invalidated so the new pin appears at the top on next view.

- [ ] **Step 1: Add the imports**

In `src/app/(modals)/new-pin.tsx`, alongside the existing imports add:
```ts
import { queryClient } from "@/lib/query-client";
import { TIMELINE_PINS_KEY } from "@/features/timeline/use-timeline-pins";
```

- [ ] **Step 2: Invalidate the timeline query after create**

In the `submit` function, the success path currently is:
```ts
      // Make sure the new pin is in the list even if realtime is off, then
      // select it so the map flies to it once this sheet closes.
      await refetch();
      selectPin(created.id);
      router.back();
```
Add the invalidation immediately after `await refetch();`:
```ts
      // Make sure the new pin is in the list even if realtime is off, then
      // select it so the map flies to it once this sheet closes.
      await refetch();
      queryClient.invalidateQueries({ queryKey: TIMELINE_PINS_KEY });
      selectPin(created.id);
      router.back();
```
Leave `refetch()` (the provider's, for the map) in place — both run.

- [ ] **Step 3: Typecheck and lint**

Run:
```bash
npx tsc --noEmit && npm run lint
```
Expected: no errors.

- [ ] **Step 4: Manual verification on device**

Run/reload, then: create a new pin via the **Novo Pin** sheet → it closes and the map flies to the new pin. Open the **Pins** timeline → the new pin is at the top of the list.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(modals)/new-pin.tsx"
git commit -m "feat: refresh timeline cache after creating a pin"
```

---

## Manual Regression Pass (after all tasks)

- [ ] Map still renders all markers (PinsProvider untouched).
- [ ] Liking/commenting a pin from the map's pin card no longer causes the timeline rows to visibly re-render/flicker (card memoized).
- [ ] Timeline: load → scroll past page 1 boundary → reach end → pull-to-refresh — all smooth.
- [ ] Create pin → appears at top of timeline.

---

## Self-Review

**Spec coverage:**
- Architecture / hybrid (QueryClientProvider alongside PinsProvider) → Task 1. ✓
- Paginated `fetchPinsPage` with `.range()` → Task 2. ✓
- `useTimelinePins` / `useInfiniteQuery` / `getNextPageParam` → Task 3. ✓
- FlatList infinite scroll, footer spinner, pull-to-refresh, window tuning → Task 5. ✓
- Memoized card (re-render churn fix) → Task 4. ✓
- Freshness: refetch-on-open (mount), invalidate-after-create → Task 1 (staleTime) + Task 6. ✓
- Error handling (initial-load error + retry) → Task 5. ✓
- Map / map-pin-card untouched → enforced by Global Constraints; no task modifies them. ✓
- Testing = manual (no runner) → reflected in every task's gate + Manual Regression Pass. ✓

**Placeholder scan:** No TBD/TODO; every code step shows complete code. ✓

**Type consistency:** `TIMELINE_PAGE_SIZE` and `fetchPinsPage` (Task 2) are consumed with the same names in Task 3. `TIMELINE_PINS_KEY` defined in Task 3 is consumed verbatim in Task 6. `queryClient` exported in Task 1 is consumed in Task 6. The hook's return shape (Task 3) matches the destructured fields used in Task 5. ✓
