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
        const zoom = await (sourceRef.current as any)?.getClusterExpansionZoom(f);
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
