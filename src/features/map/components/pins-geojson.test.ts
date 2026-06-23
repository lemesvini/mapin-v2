import type { Pin } from "@/features/pins/types";
import { pinsToFeatureCollection } from "./pins-geojson";

function makePin(over: Partial<Pin> = {}): Pin {
  return {
    id: "p1",
    lat: -27.0965,
    lng: -52.6166,
    text: "hi",
    imageUrl: null,
    author: null,
    createdAt: "2026-01-01T00:00:00Z",
    likesCount: 0,
    ...over,
  };
}

describe("pinsToFeatureCollection", () => {
  it("returns an empty FeatureCollection for no pins", () => {
    const fc = pinsToFeatureCollection([]);
    expect(fc).toEqual({ type: "FeatureCollection", features: [] });
  });

  it("maps a pin to a Point feature with [lng, lat] order and id in properties", () => {
    const fc = pinsToFeatureCollection([makePin({ id: "abc", lat: 10, lng: 20 })]);
    expect(fc.features).toHaveLength(1);
    const f = fc.features[0];
    expect(f.geometry).toEqual({ type: "Point", coordinates: [20, 10] });
    expect(f.properties).toEqual({ id: "abc" });
    expect(f.id).toBe("abc");
  });

  it("keeps one feature per pin", () => {
    const fc = pinsToFeatureCollection([makePin({ id: "a" }), makePin({ id: "b" })]);
    expect(fc.features.map((f) => f.id)).toEqual(["a", "b"]);
  });
});
