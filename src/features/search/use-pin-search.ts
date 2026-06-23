import { useMemo } from "react";
import { usePins } from "@/features/pins/pins-provider";
import type { Pin } from "@/features/pins/types";

/**
 * Lowercase and strip diacritics so a query like "anonimo" matches "anônimo".
 * pt-BR content is accented, so folding both sides keeps search forgiving.
 */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * Client-side search over the in-memory pin set (`usePins`, which holds every
 * pin newest-first). Matches the query as a case- and accent-insensitive
 * substring of the pin's author OR text. A blank query returns no results —
 * the screen shows a prompt in that case rather than the full list.
 */
export function usePinSearch(query: string): Pin[] {
  const { pins } = usePins();
  return useMemo(() => {
    const q = fold(query.trim());
    if (!q) return [];
    return pins.filter(
      (pin) =>
        fold(pin.text).includes(q) ||
        (pin.author != null && fold(pin.author).includes(q)),
    );
  }, [pins, query]);
}
