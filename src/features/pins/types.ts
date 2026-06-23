/** A pin dropped on the map, as the app uses it (camelCase). */
export type Pin = {
  id: string;
  /** Latitude (WGS84). Mapbox expects coordinates as [lng, lat]. */
  lat: number;
  /** Longitude (WGS84). */
  lng: number;
  text: string;
  /** Photo URL, or a legacy Spotify/YouTube link, or null. */
  imageUrl: string | null;
  /** Display name(s) of who created it, or null when anonymous. */
  author: string | null;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /** Derived from the `likes` table (count of rows), NOT a column on `pins`. */
  likesCount: number;
};

/** A comment on a pin. */
export type PinComment = {
  id: string;
  pinId: string;
  text: string;
  author: string | null;
  createdAt: string;
};

// --- Live DB row shapes (snake_case), confirmed against the restored schema ---

/** `pins`: id, lat, lng, text, image_url, author, created_at. */
export type PinRow = {
  id: string;
  lat: number;
  lng: number;
  text: string;
  image_url: string | null;
  author: string | null;
  created_at: string;
};

/** `comments`: id, pin_id, text, author, created_at. */
export type CommentRow = {
  id: string;
  pin_id: string;
  text: string;
  author: string | null;
  created_at: string;
};

/** `likes`: id, pin_id, created_at. (No identity column — append-only.) */
export type LikeRow = {
  id: string;
  pin_id: string;
  created_at: string;
};

export function mapPinRow(row: PinRow): Pin {
  return {
    id: row.id,
    lat: row.lat,
    lng: row.lng,
    text: row.text,
    imageUrl: row.image_url,
    author: row.author,
    createdAt: row.created_at,
    // Filled in by PinsProvider from the like counts; default 0 here.
    likesCount: 0,
  };
}

export function mapCommentRow(row: CommentRow): PinComment {
  return {
    id: row.id,
    pinId: row.pin_id,
    text: row.text,
    author: row.author,
    createdAt: row.created_at,
  };
}
