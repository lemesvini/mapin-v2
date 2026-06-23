import type { Pin } from "@/features/pins/types";

/** Properties carried on each pin feature. Only the id travels — the card
 *  resolves the live pin (and its realtime like count) from context. */
export type PinFeatureProps = { id: string };

/**
 * Build a GeoJSON FeatureCollection of Point features (one per pin) to feed a
 * clustering `ShapeSource`. Coordinates are `[lng, lat]` (GeoJSON order).
 */
export function pinsToFeatureCollection(
  pins: Pin[],
): GeoJSON.FeatureCollection<GeoJSON.Point, PinFeatureProps> {
  return {
    type: "FeatureCollection",
    features: pins.map((p) => ({
      type: "Feature",
      id: p.id,
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: { id: p.id },
    })),
  };
}
