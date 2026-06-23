import { decode } from "base64-arraybuffer";
import { supabase } from "@/lib/supabase";
import {
  mapCommentRow,
  mapPinRow,
  type CommentRow,
  type LikeRow,
  type Pin,
  type PinComment,
  type PinRow,
} from "./types";

const PIN_IMAGES_BUCKET = "pin-images";

/**
 * RFC4122 v4 UUID. The `id` columns are `text` populated from a backup of
 * UUID-format strings, so we can't assume a DB default exists — supplying our
 * own id makes every insert schema-agnostic (and lets us dedupe realtime echoes
 * against the row we just created). Math.random is fine at this app's scale.
 */
export function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** All pins, newest first. */
export async function fetchPins(): Promise<Pin[]> {
  const { data, error } = await supabase
    .from("pins")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as PinRow[]).map(mapPinRow);
}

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

/**
 * Like count per pin, tallied in JS from the append-only `likes` table.
 * Simple and fine for this volume; a `pin_like_counts` view is a future
 * optimization if it grows.
 */
export async function fetchLikeCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase.from("likes").select("pin_id");
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data as Pick<LikeRow, "pin_id">[]) {
    counts[row.pin_id] = (counts[row.pin_id] ?? 0) + 1;
  }
  return counts;
}

export async function createPin(input: {
  lat: number;
  lng: number;
  text: string;
  author: string | null;
  imageUrl: string | null;
}): Promise<Pin> {
  const row: PinRow = {
    id: uuid(),
    lat: input.lat,
    lng: input.lng,
    text: input.text,
    image_url: input.imageUrl,
    author: input.author,
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("pins")
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return mapPinRow(data as PinRow);
}

/**
 * Liking a pin = inserting a row (append-only; count is derived from row count).
 * Accepts the row id so the caller can dedupe its own realtime echo.
 */
export async function addLike(pinId: string, id: string = uuid()): Promise<void> {
  const { error } = await supabase.from("likes").insert({
    id,
    pin_id: pinId,
    created_at: new Date().toISOString(),
  } satisfies LikeRow);
  if (error) throw error;
}

/** Comment count per pin, tallied in JS — drives the card's comment badge. */
export async function fetchCommentCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase.from("comments").select("pin_id");
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data as Pick<CommentRow, "pin_id">[]) {
    counts[row.pin_id] = (counts[row.pin_id] ?? 0) + 1;
  }
  return counts;
}

export async function fetchComments(pinId: string): Promise<PinComment[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("*")
    .eq("pin_id", pinId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as CommentRow[]).map(mapCommentRow);
}

export async function createComment(
  pinId: string,
  input: { text: string; author: string | null },
): Promise<PinComment> {
  const row: CommentRow = {
    id: uuid(),
    pin_id: pinId,
    text: input.text,
    author: input.author,
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("comments")
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return mapCommentRow(data as CommentRow);
}

/**
 * Upload a picked photo (base64) to Storage and return its public URL.
 * We decode the base64 to an ArrayBuffer and upload that with an explicit
 * contentType — this avoids the known React Native bug where uploading a
 * `Blob`/`fetch(uri)` body produces a 0-byte object. The returned URL ends in
 * an image extension so the card's `isImageUrl` check renders it as a photo.
 */
export async function uploadPinImage(input: {
  base64: string;
  mimeType?: string | null;
}): Promise<string> {
  const mimeType = input.mimeType || "image/jpeg";
  const ext = mimeType.includes("png")
    ? "png"
    : mimeType.includes("webp")
      ? "webp"
      : mimeType.includes("heic") || mimeType.includes("heif")
        ? "heic"
        : "jpg";
  const path = `${uuid()}.${ext}`;

  const { error } = await supabase.storage
    .from(PIN_IMAGES_BUCKET)
    .upload(path, decode(input.base64), { contentType: mimeType, upsert: false });
  if (error) throw error;

  const { data } = supabase.storage.from(PIN_IMAGES_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
