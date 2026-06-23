# Clustered Map Pins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render all pins on the Mapbox map with native clustering for performance; tapping an individual pin opens its card, tapping a cluster zooms in to expand it.

**Architecture:** A single `Mapbox.ShapeSource` with `cluster` enabled receives a GeoJSON FeatureCollection built from the pins already loaded by `PinsProvider`. Mapbox clusters natively (supercluster) and draws cluster bubbles + a red pin icon via style layers on the GPU. Taps route through `ShapeSource.onPress`: clusters call `getClusterExpansionZoom` and fly the camera; individual pins call the existing `selectPin(id)`, which already opens `MapPinCard` and flies the camera.

**Tech Stack:** Expo SDK 56, React Native 0.85, `@rnmapbox/maps` v10.3.1, `@supabase/supabase-js` (unchanged), TypeScript, `@types/geojson` (already installed), jest-expo (added in Task 1).

## Global Constraints

- **Expo SDK 56:** Before writing any RN/Expo code, consult the versioned docs at https://docs.expo.dev/versions/v56.0.0/ (per `AGENTS.md`).
- **Mapbox:** `@rnmapbox/maps` `10.3.1`. Use native source-level clustering (`ShapeSource cluster`). Do NOT use `PointAnnotation` per pin.
- **No backend changes.** Reuse `PinsProvider` (`usePins`), its Supabase realtime, `useSelectedPin` (`selectPin`), and `MapPinCard`. Target scale: up to ~5k pins, loaded client-side.
- **Coordinates are `[lng, lat]`** (GeoJSON / Mapbox order), never `[lat, lng]`.
- **Feature properties carry only `{ id }`.** The card resolves the live pin from context so realtime updates still reflect in an open card.
- **Path aliases:** `@/*` → `./src/*`, `@/assets/*` → `./assets/*` (from `tsconfig.json`).
- **GeoJSON types:** use the global `GeoJSON.*` namespace (`@types/geojson` is installed); no runtime `geojson` import.
- **Git:** the user has asked to skip commits for now. The `Commit` steps below are written for completeness but are OPTIONAL — skip them unless the user asks to commit. Do not push.

---

### Task 1: Test infra + `pinsToFeatureCollection` helper

Stand up jest-expo (the project currently has no test runner) and TDD the pure pin→GeoJSON helper in its own RN-free module so it is unit-testable without mocking native modules.

**Files:**
- Create: `babel.config.js`
- Modify: `package.json` (add `test` script + `jest` config + devDependencies)
- Create: `src/features/map/components/pins-geojson.ts`
- Test: `src/features/map/components/pins-geojson.test.ts`

**Interfaces:**
- Consumes: `Pin` type from `src/features/pins/types.ts` (`{ id, lat, lng, text, imageUrl, author, createdAt, likesCount }`).
- Produces: `pinsToFeatureCollection(pins: Pin[]): GeoJSON.FeatureCollection<GeoJSON.Point, { id: string }>` and exported type `PinFeatureProps = { id: string }`. Each feature: `{ type: "Feature", id: pin.id, geometry: { type: "Point", coordinates: [pin.lng, pin.lat] }, properties: { id: pin.id } }`.

- [ ] **Step 1: Install the test runner**

Run:
```bash
npm install --save-dev jest-expo@~56.0.0 jest @types/jest
```
Expected: packages added to `devDependencies`, no peer-dependency errors that abort install.

- [ ] **Step 2: Create `babel.config.js`** (jest-expo transforms via babel; the project has none yet)

```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
  };
};
```

- [ ] **Step 3: Add the `test` script and jest config to `package.json`**

In the `"scripts"` object add:
```json
"test": "jest"
```
At the top level of `package.json` add a `"jest"` key:
```json
"jest": {
  "preset": "jest-expo",
  "moduleNameMapper": {
    "^@/(.*)$": "<rootDir>/src/$1"
  }
}
```

- [ ] **Step 4: Write the failing test**

Create `src/features/map/components/pins-geojson.test.ts`:
```ts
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
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `npm test -- pins-geojson`
Expected: FAIL — `Cannot find module './pins-geojson'` (the implementation does not exist yet).

- [ ] **Step 6: Write the minimal implementation**

Create `src/features/map/components/pins-geojson.ts`:
```ts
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
```

- [ ] **Step 7: Run the test to verify it passes**

Run: `npm test -- pins-geojson`
Expected: PASS — 3 passing tests.

- [ ] **Step 8: Commit** (OPTIONAL — only if the user wants commits)

```bash
git add babel.config.js package.json package-lock.json src/features/map/components/pins-geojson.ts src/features/map/components/pins-geojson.test.ts
git commit -m "feat(map): add pinsToFeatureCollection helper + jest-expo setup"
```

---

### Task 2: Placeholder red pin asset

Generate a dependency-free placeholder red map-pin PNG. SF Symbols cannot be used in a native `SymbolLayer`, so a real raster asset is required. This is a placeholder — swap it for brand art later by replacing the file at the same path.

**Files:**
- Create: `assets/images/map-pin.png`
- Create (temporary): `scripts/gen-map-pin.py` (generator; may be deleted after running)

**Interfaces:**
- Produces: a `120×150` RGBA PNG at `assets/images/map-pin.png`, loadable via `require("@/assets/images/map-pin.png")`.

- [ ] **Step 1: Add the generator script**

Create `scripts/gen-map-pin.py` (pure Python stdlib — no PIL, no third-party deps):
```python
#!/usr/bin/env python3
"""Generate a placeholder red map-pin PNG (no third-party deps).

Draws a classic teardrop pin (domed head + tapering point) in red with a
white center dot, supersampled 3x for smooth edges. Replace this asset with
brand art later; only the PNG at the output path matters to the app.
"""
import struct, zlib, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "assets/images/map-pin.png"
W, H = 120, 150          # final size
SS = 3                   # supersample factor
RED = (0xE1, 0x1D, 0x2A) # pin fill
WHITE = (0xFF, 0xFF, 0xFF)

cx = W / 2
cy = 52.0                # head center y
R = 46.0                 # head radius
tip_y = H - 4.0          # point tip y
hole_r = 17.0            # white center dot radius

def sample(x, y):
    if y <= cy:
        inside = (x - cx) ** 2 + (y - cy) ** 2 <= R * R
    else:
        w = R * (tip_y - y) / (tip_y - cy)
        inside = w > 0 and abs(x - cx) <= w
    if not inside:
        return (0, 0, 0, 0)
    if (x - cx) ** 2 + (y - cy) ** 2 <= hole_r * hole_r:
        return (*WHITE, 255)
    return (*RED, 255)

raw = bytearray()
for py in range(H):
    raw.append(0)  # PNG filter byte (none) per scanline
    for px in range(W):
        r = g = b = a = 0
        for sy in range(SS):
            for sx in range(SS):
                cr, cg, cb, ca = sample(px + (sx + 0.5) / SS, py + (sy + 0.5) / SS)
                r += cr * ca; g += cg * ca; b += cb * ca; a += ca
        n = SS * SS
        if a == 0:
            raw += bytes((0, 0, 0, 0))
        else:
            raw += bytes((round(r / a), round(g / a), round(b / a), round(a / n)))

def chunk(tag, data):
    c = tag + data
    return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)

png = b"\x89PNG\r\n\x1a\n"
png += chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))
png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
png += chunk(b"IEND", b"")
with open(OUT, "wb") as f:
    f.write(png)
print(f"wrote {OUT} ({W}x{H}, {len(png)} bytes)")
```

- [ ] **Step 2: Generate the asset**

Run:
```bash
python3 scripts/gen-map-pin.py assets/images/map-pin.png
```
Expected: prints `wrote assets/images/map-pin.png (120x150, ~1000 bytes)`.

- [ ] **Step 3: Verify the PNG is valid**

Run: `sips -g pixelWidth -g pixelHeight -g hasAlpha assets/images/map-pin.png`
Expected: `pixelWidth: 120`, `pixelHeight: 150`, `hasAlpha: yes`.

- [ ] **Step 4: Commit** (OPTIONAL — only if the user wants commits)

```bash
git add assets/images/map-pin.png scripts/gen-map-pin.py
git commit -m "feat(map): add placeholder red pin marker asset"
```

---

### Task 3: `MapPins` component (clustered source + layers + tap handling)

Render the clustering source and layers, register the pin icon, and wire taps. Verification is by typecheck + manual on-device run (native style layers are not meaningfully unit-testable).

**Files:**
- Create: `src/features/map/components/map-pins.tsx`

**Interfaces:**
- Consumes: `usePins()` → `{ pins: Pin[] }`; `useSelectedPin()` → `{ selectPin(id: string): void }`; `pinsToFeatureCollection` (Task 1); the asset `@/assets/images/map-pin.png` (Task 2).
- Produces: `MapPins` React component with prop `camera: React.RefObject<ComponentRef<typeof Mapbox.Camera> | null>`. Must be rendered as a child of `Mapbox.MapView`.

- [ ] **Step 1: Create the component**

Create `src/features/map/components/map-pins.tsx`:
```tsx
import { useMemo, useRef, type ComponentRef, type RefObject } from "react";
import Mapbox from "@rnmapbox/maps";
import { usePins } from "@/features/pins/pins-provider";
import { useSelectedPin } from "@/features/map/selected-pin";
import { pinsToFeatureCollection } from "./pins-geojson";

const PIN_ICON = require("@/assets/images/map-pin.png");

export function MapPins({
  camera,
}: {
  camera: RefObject<ComponentRef<typeof Mapbox.Camera> | null>;
}) {
  const { pins } = usePins();
  const { selectPin } = useSelectedPin();
  const sourceRef = useRef<ComponentRef<typeof Mapbox.ShapeSource>>(null);

  // One Point feature per pin; recomputed only when the pin list changes
  // (realtime inserts/removes flow through here automatically).
  const shape = useMemo(() => pinsToFeatureCollection(pins), [pins]);

  const handlePress = async (e: { features: GeoJSON.Feature[] }) => {
    const f = e.features?.[0];
    if (!f) return;
    const props = (f.properties ?? {}) as { cluster?: boolean; id?: string };

    // Tap a cluster -> zoom to the level where it splits.
    if (props.cluster) {
      try {
        const zoom = await sourceRef.current?.getClusterExpansionZoom(f);
        const coords = (f.geometry as GeoJSON.Point).coordinates as [
          number,
          number,
        ];
        camera.current?.setCamera({
          centerCoordinate: coords,
          zoomLevel: (zoom ?? 14) + 0.5,
          animationDuration: 500,
        });
      } catch (err) {
        console.warn("[map-pins] cluster expand failed", err);
      }
      return;
    }

    // Tap an individual pin -> open its card (existing selected-pin flow flies
    // the camera and renders MapPinCard).
    if (typeof props.id === "string") selectPin(props.id);
  };

  return (
    <>
      <Mapbox.Images images={{ mapinPin: PIN_ICON }} />
      <Mapbox.ShapeSource
        id="pins"
        ref={sourceRef}
        shape={shape}
        cluster
        clusterRadius={50}
        clusterMaxZoomLevel={14}
        onPress={handlePress}
      >
        <Mapbox.CircleLayer
          id="clusters"
          filter={["has", "point_count"]}
          style={{
            circleColor: "#E11D2A",
            circleOpacity: 0.9,
            circleRadius: ["step", ["get", "point_count"], 16, 10, 20, 50, 26],
            circleStrokeWidth: 3,
            circleStrokeColor: "rgba(255,255,255,0.6)",
          }}
        />
        <Mapbox.SymbolLayer
          id="cluster-count"
          filter={["has", "point_count"]}
          style={{
            textField: ["get", "point_count_abbreviated"],
            textSize: 13,
            textColor: "#FFFFFF",
            textAllowOverlap: true,
            textIgnorePlacement: true,
          }}
        />
        <Mapbox.SymbolLayer
          id="pin"
          filter={["!", ["has", "point_count"]]}
          style={{
            iconImage: "mapinPin",
            iconSize: 0.25,
            iconAnchor: "bottom",
            iconAllowOverlap: true,
          }}
        />
      </Mapbox.ShapeSource>
    </>
  );
}
```

- [ ] **Step 2: Typecheck the new component**

Run: `npx tsc --noEmit`
Expected: no NEW type errors referencing `src/features/map/components/map-pins.tsx`. (If `getClusterExpansionZoom` is reported missing on the ref type, cast the ref usage as `(sourceRef.current as any)?.getClusterExpansionZoom(f)` — it exists at runtime in v10.3.1; prefer no cast if types resolve.)

- [ ] **Step 3: Commit** (OPTIONAL — only if the user wants commits)

```bash
git add src/features/map/components/map-pins.tsx
git commit -m "feat(map): add clustered MapPins source + layers + tap handling"
```

---

### Task 4: Mount `MapPins` in the map screen

Wire the component into the map and pass the existing camera ref so cluster taps can drive the camera. Final verification is the full flow on a device/simulator.

**Files:**
- Modify: `src/app/index.tsx`

**Interfaces:**
- Consumes: `MapPins` (Task 3); the existing `cameraRef` already declared in `index.tsx` (`useRef<ComponentRef<typeof Mapbox.Camera>>(null)`).

- [ ] **Step 1: Import `MapPins`**

Add to the imports near the other `@/features/map` imports in `src/app/index.tsx`:
```tsx
import { MapPins } from "@/features/map/components/map-pins";
```

- [ ] **Step 2: Render `MapPins` inside the map**

In `src/app/index.tsx`, inside `<Mapbox.MapView>`, immediately AFTER the `<Mapbox.Camera ... />` element (around line 165), add:
```tsx
<MapPins camera={cameraRef} />
```
The surrounding block should read:
```tsx
          <Mapbox.Camera
            ref={cameraRef}
            defaultSettings={{
              centerCoordinate: FALLBACK_COORDINATE,
              zoomLevel: 1.5,
              pitch: 0,
              heading: 0,
            }}
          />
          <MapPins camera={cameraRef} />
        </Mapbox.MapView>
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no NEW type errors in `src/app/index.tsx`. If `cameraRef` (typed `RefObject<ComponentRef<typeof Mapbox.Camera>>`) is not assignable to the `MapPins` `camera` prop (`RefObject<... | null>`), they are compatible in React 19 types; if a mismatch appears, widen the `MapPins` prop to `RefObject<ComponentRef<typeof Mapbox.Camera>>` to match the source ref exactly.

- [ ] **Step 4: Run on a simulator/device and verify the full flow**

Run: `npx expo run:ios` (or `npx expo run:android`).
Verify, with several pins present in Supabase:
1. Zoomed out → pins collapse into red count bubbles with white numbers.
2. Zoom in → clusters split; individual red pins appear.
3. Tap a cluster → camera animates to the expansion zoom and the cluster splits.
4. Tap a pin → `MapPinCard` opens for that pin and the camera flies in (existing behavior).
5. Create a new pin (existing flow) → it appears on the map without a reload (realtime).

If the pin icon is too large/small, adjust `iconSize` (Task 3, `pin` layer); `0.25` is a starting value for the 120×150 asset.

- [ ] **Step 5: Commit** (OPTIONAL — only if the user wants commits)

```bash
git add src/app/index.tsx
git commit -m "feat(map): render clustered pins on the map screen"
```

---

## Self-Review

**1. Spec coverage:**
- Clustering for performance → Task 3 (`ShapeSource cluster` + layers), helper in Task 1. ✓
- Tap pin → open card → Task 3 `handlePress` → `selectPin(id)`; existing flow opens `MapPinCard`. ✓
- Tap cluster → zoom to expand → Task 3 `getClusterExpansionZoom` + camera. ✓
- Red pin image + count bubbles → Task 2 asset + Task 3 `iconImage`/`CircleLayer`/count `SymbolLayer`. ✓
- Reuse `PinsProvider`/realtime/`selected-pin`/`MapPinCard`, no backend changes → Tasks 3–4 consume existing context; no API/DB edits. ✓
- Pure, testable helper → Task 1 (`pins-geojson.ts` + jest). ✓
- `[lng, lat]` order, id-only properties → enforced in Task 1 helper + asserted in tests. ✓
- Empty/loading pins, globe+terrain, realtime edge cases → empty FeatureCollection handled by helper; layers no-op on empty; realtime via `useMemo` on `pins`. ✓

**2. Placeholder scan:** No TBD/TODO/"handle edge cases"/"write tests for the above" — every code and command step is concrete. ✓

**3. Type consistency:** `pinsToFeatureCollection` signature, `PinFeatureProps`, the `{ id }` properties shape, and the `camera` ref prop type are used identically across Tasks 1, 3, and 4. The `mapinPin` image key registered in `<Mapbox.Images>` matches the `iconImage: "mapinPin"` in the `pin` layer. Filter expressions `["has","point_count"]` / `["!",["has","point_count"]]` are consistent across the three layers. ✓
