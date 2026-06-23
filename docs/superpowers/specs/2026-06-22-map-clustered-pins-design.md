# Clustered pins on the map — design

**Date:** 2026-06-22
**Status:** Approved (direction); pending spec review

## Goal

Render the app's pins on the Mapbox map so that they:

1. **Cluster** when zoomed out, so drawing thousands of pins never hurts performance.
2. **Open the pin card** when an individual pin is tapped.
3. **Zoom in to expand** when a cluster is tapped.

Target scale: **up to ~5k pins**, loaded client-side. No backend changes.

## Background / current state

- Map screen: [src/app/index.tsx](../../../src/app/index.tsx) renders `Mapbox.MapView` + `Mapbox.Camera` (globe projection, optional 3D terrain). **No pins are drawn on the map today.**
- Pin data: `PinsProvider` ([src/features/pins/pins-provider.tsx](../../../src/features/pins/pins-provider.tsx)) already loads **all** pins via `fetchPins()` (`select("*")`) and keeps them current with Supabase realtime (INSERT/UPDATE/DELETE). `usePins()` exposes `pins: Pin[]`.
- A `Pin` ([src/features/pins/types.ts](../../../src/features/pins/types.ts)) has `id, lat, lng, text, imageUrl, author, createdAt, likesCount`. `lat`/`lng` are plain numeric columns (no PostGIS).
- Selection plumbing already exists: `useSelectedPin()` holds `selectedPinId`; setting it makes `index.tsx` resolve the live pin, fly the camera to it, and render `MapPinCard` ([src/features/map/components/map-pin-card.tsx](../../../src/features/map/components/map-pin-card.tsx)) as a floating card. **So "tap → card" only needs the tap to call `selectPin(id)`.**

## Approach (chosen)

**Native source-level clustering** with `@rnmapbox/maps` v10 (installed: `^10.3.1`). One `Mapbox.ShapeSource` receives a GeoJSON `FeatureCollection` with `cluster` enabled; Mapbox clusters on the native side (supercluster) and renders via GPU style layers. The JS side never mounts a view per pin.

Rejected alternatives:
- **`PointAnnotation` per pin** — one RN view per marker; does not cluster and degrades past a few hundred pins. This is the performance problem we are avoiding.
- **Server-side viewport + PostGIS clustering** — correct at 100k+, overkill at 5k, much larger change. Documented as the future path if scale grows.

## Components

### New: `src/features/map/components/map-pins.tsx`

A self-contained component rendered as a child of `Mapbox.MapView`. Responsibilities:

- Read `usePins()` (the already-loaded, realtime pin list) and `useSelectedPin()` (`selectPin`).
- Build a memoized GeoJSON `FeatureCollection` from `pins`: each pin → a `Point` feature at `[lng, lat]` with `properties: { id: pin.id }`. **Only the id travels in properties** — the card resolves the full live pin from context (matching the existing selected-pin pattern, so realtime updates still reflect in an open card).
- Receive the shared camera ref as a prop (`camera`) so it can drive cluster-expansion zoom.
- Render:
  - `<Mapbox.Images images={{ mapinPin: require("@/assets/images/map-pin.png") }} />` — registers the red pin icon.
  - `<Mapbox.ShapeSource id="pins" ref={sourceRef} shape={featureCollection} cluster clusterRadius={50} clusterMaxZoomLevel={14} onPress={handlePress}>` containing three layers:
    - `CircleLayer` id `clusters`, filter `["has", "point_count"]` — red bubble; `circleRadius` stepped by `point_count` (e.g. 18 → 22 → 28), `circleColor` red, subtle stroke.
    - `SymbolLayer` id `cluster-count`, filter `["has", "point_count"]` — `textField: ["get", "point_count_abbreviated"]`, white, `textSize` ~12, `textIgnorePlacement`/`textAllowOverlap` true.
    - `SymbolLayer` id `pin`, filter `["!", ["has", "point_count"]]` — `iconImage: "mapinPin"`, `iconAllowOverlap: true`, `iconAnchor: "bottom"`, `iconSize` tuned to the asset.

### Pure helper: `pinsToFeatureCollection(pins: Pin[]): FeatureCollection`

Extracted so it can be unit-tested without the map. Maps each pin to a Point feature; tolerates an empty array (returns an empty FeatureCollection).

### New asset: `assets/images/map-pin.png`

A red teardrop/pin icon (placeholder, swappable for brand art). Provided at @1x/@2x/@3x or a single high-res PNG. **SF Symbols (`expo-symbols`) cannot be used in a native SymbolLayer, which is why a real PNG is required.**

### Edited: `src/app/index.tsx`

- Render `<MapPins camera={cameraRef} />` inside `Mapbox.MapView` (after the camera).
- No change to the existing selected-pin → fly-to → `MapPinCard` flow; it already does the right thing when `selectPin(id)` is called.

## Data flow

```
Supabase pins (+realtime)
  → PinsProvider.usePins().pins
    → MapPins: pinsToFeatureCollection(pins)  [useMemo]
      → ShapeSource(cluster) → native supercluster → CircleLayer / SymbolLayers
```

Tap handling in `handlePress(e)` using `f = e.features[0]`:

- **Cluster** (`f.properties.point_count` present):
  `const zoom = await sourceRef.current.getClusterExpansionZoom(f);`
  `camera.current?.setCamera({ centerCoordinate: f.geometry.coordinates, zoomLevel: zoom, animationDuration: 500 });`
- **Individual pin** (no `point_count`):
  `selectPin(f.properties.id);` → existing effect flies the camera and opens `MapPinCard`.

## Edge cases

- **Empty / loading pins** → empty FeatureCollection; layers render nothing, no crash.
- **Globe projection + 3D terrain** — already enabled; clustering composes with both.
- **Realtime add/remove** — `pins` changes → memoized FeatureCollection changes → source updates. No extra wiring.
- **Selected pin** — leave the standard pin icon; the floating card already signals selection. (Optional later: a `selected` feature-state to highlight it.)
- **`getClusterExpansionZoom` rejection** — wrap in try/catch; on error, fall back to a fixed zoom-in on the cluster coordinate.

## Testing / verification

- **Unit:** `pinsToFeatureCollection` — empty input → empty collection; a pin → one Point feature with `[lng, lat]` order and `properties.id`.
- **Manual on device:**
  1. Zoomed out → pins collapse into red count bubbles.
  2. Zoom in → clusters split, individual red pins appear.
  3. Tap a cluster → camera zooms to its expansion level and it splits.
  4. Tap a pin → `MapPinCard` opens for that pin and the camera flies in.
  5. Create a new pin → it appears on the map without reload (realtime).

## Out of scope

- Server-side viewport / PostGIS clustering (future, if scale exceeds ~tens of thousands).
- Custom selected-pin highlight styling.
- Clustering tuning beyond sensible defaults (`clusterRadius` 50, `clusterMaxZoomLevel` 14).

## References

- [rnmapbox ShapeSource](https://rnmapbox.github.io/docs/components/ShapeSource)
- [rnmapbox Earthquakes clustering example](https://rnmapbox.github.io/docs/examples/SymbolCircleLayer/Earthquakes)
- [rnmapbox Custom image icon example](https://rnmapbox.github.io/docs/examples/SymbolCircleLayer/CustomIconNativeAsset)
