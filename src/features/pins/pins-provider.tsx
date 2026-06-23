import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";
import {
  addLike,
  fetchCommentCounts,
  fetchLikeCounts,
  fetchPins,
  uuid,
} from "./api";
import { mapPinRow, type Pin, type PinRow } from "./types";

type PinsContextValue = {
  /** All pins, newest first, each with its derived `likesCount`. */
  pins: Pin[];
  /** Raw like counts keyed by pin id. */
  likeCounts: Record<string, number>;
  /** Comment counts keyed by pin id (drives the card's comment badge). */
  commentCounts: Record<string, number>;
  loading: boolean;
  /** Re-pull pins + counts (also used as a fallback when realtime is off). */
  refetch: () => Promise<void>;
  /** Like a pin: optimistic count bump + insert; realtime echo is deduped. */
  likePin: (pinId: string) => Promise<void>;
};

const PinsContext = createContext<PinsContextValue | null>(null);

export function PinsProvider({ children }: { children: ReactNode }) {
  // `rawPins` carry likesCount: 0; the real count is merged in from `likeCounts`
  // below so there's a single source of truth for counts (realtime only touches
  // `likeCounts`).
  const [rawPins, setRawPins] = useState<Pin[]>([]);
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>(
    {},
  );
  const [loading, setLoading] = useState(true);
  // Ids of like rows this client just inserted, so we can skip their realtime
  // echo (we already counted them optimistically) without double-counting.
  const pendingLikeIds = useRef<Set<string>>(new Set());

  const refetch = useCallback(async () => {
    const [nextPins, nextLikes, nextComments] = await Promise.all([
      fetchPins(),
      fetchLikeCounts(),
      fetchCommentCounts(),
    ]);
    setRawPins(nextPins);
    setLikeCounts(nextLikes);
    setCommentCounts(nextComments);
  }, []);

  // Initial load.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refetch();
      } catch (err) {
        console.warn("[pins] initial load failed", err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refetch]);

  // Realtime: keep the pin list and like counts current without refetching.
  useEffect(() => {
    const channel = supabase
      .channel("pins-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pins" },
        (payload) => {
          setRawPins((prev) => {
            if (payload.eventType === "INSERT") {
              const pin = mapPinRow(payload.new as PinRow);
              if (prev.some((p) => p.id === pin.id)) return prev; // dedupe our own insert
              return [pin, ...prev];
            }
            if (payload.eventType === "UPDATE") {
              const pin = mapPinRow(payload.new as PinRow);
              return prev.map((p) => (p.id === pin.id ? pin : p));
            }
            if (payload.eventType === "DELETE") {
              const oldId = (payload.old as Partial<PinRow>).id;
              return prev.filter((p) => p.id !== oldId);
            }
            return prev;
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "likes" },
        (payload) => {
          const row = payload.new as { id?: string; pin_id?: string };
          // Our own optimistic likes are already counted — skip their echo.
          if (row.id && pendingLikeIds.current.has(row.id)) {
            pendingLikeIds.current.delete(row.id);
            return;
          }
          if (!row.pin_id) return;
          setLikeCounts((prev) => ({
            ...prev,
            [row.pin_id!]: (prev[row.pin_id!] ?? 0) + 1,
          }));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "comments" },
        (payload) => {
          const pinId = (payload.new as { pin_id?: string }).pin_id;
          if (!pinId) return;
          setCommentCounts((prev) => ({
            ...prev,
            [pinId]: (prev[pinId] ?? 0) + 1,
          }));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const likePin = useCallback(async (pinId: string) => {
    const id = uuid();
    pendingLikeIds.current.add(id);
    setLikeCounts((prev) => ({ ...prev, [pinId]: (prev[pinId] ?? 0) + 1 }));
    try {
      await addLike(pinId, id);
    } catch (err) {
      // Roll back the optimistic bump on failure.
      pendingLikeIds.current.delete(id);
      setLikeCounts((prev) => ({
        ...prev,
        [pinId]: Math.max(0, (prev[pinId] ?? 1) - 1),
      }));
      console.warn("[pins] like failed", err);
    }
  }, []);

  const pins = useMemo(
    () =>
      rawPins.map((p) => ({ ...p, likesCount: likeCounts[p.id] ?? 0 })),
    [rawPins, likeCounts],
  );

  const value = useMemo<PinsContextValue>(
    () => ({ pins, likeCounts, commentCounts, loading, refetch, likePin }),
    [pins, likeCounts, commentCounts, loading, refetch, likePin],
  );

  return <PinsContext.Provider value={value}>{children}</PinsContext.Provider>;
}

export function usePins() {
  const ctx = useContext(PinsContext);
  if (!ctx) {
    throw new Error("usePins must be used within a PinsProvider");
  }
  return ctx;
}
