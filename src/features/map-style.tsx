import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SFSymbol } from "expo-symbols";

export type MapStyle = {
  id: string;
  label: string;
  description: string;
  url: string;
  icon: SFSymbol;
  /** Fallback color shown behind the preview thumbnail while it loads / if it fails. */
  swatch: string;
};

/** Basemaps the user can switch between. `url` is passed straight to MapView's styleURL. */
export const MAP_STYLES: MapStyle[] = [
  {
    id: "standard",
    label: "Padrão",
    description: "Mapa 3D com edifícios e relevo",
    url: "mapbox://styles/mapbox/standard",
    icon: "building.2.fill",
    swatch: "#C8D2DC",
  },
  {
    id: "satellite",
    label: "Satélite",
    description: "Imagens de satélite em 3D",
    url: "mapbox://styles/mapbox/standard-satellite",
    icon: "globe.americas.fill",
    swatch: "#4B5942",
  },
  {
    id: "streets",
    label: "Ruas",
    description: "Mapa de ruas detalhado",
    url: "mapbox://styles/mapbox/streets-v11",
    icon: "map.fill",
    swatch: "#E8E3DB",
  },
  {
    id: "dark",
    label: "Escuro",
    description: "Tema escuro de baixo contraste",
    url: "mapbox://styles/mapbox/dark-v10",
    icon: "moon.fill",
    swatch: "#2B2F36",
  },
];

type MapStyleContextValue = {
  style: MapStyle;
  setStyleId: (id: string) => void;
  terrain3D: boolean;
  setTerrain3D: (enabled: boolean) => void;
};

const MapStyleContext = createContext<MapStyleContextValue | null>(null);

export function MapStyleProvider({ children }: { children: ReactNode }) {
  const [styleId, setStyleId] = useState(MAP_STYLES[0].id);
  const [terrain3D, setTerrain3D] = useState(true);

  const value = useMemo<MapStyleContextValue>(() => {
    const style = MAP_STYLES.find((s) => s.id === styleId) ?? MAP_STYLES[0];
    return { style, setStyleId, terrain3D, setTerrain3D };
  }, [styleId, terrain3D]);

  return (
    <MapStyleContext.Provider value={value}>
      {children}
    </MapStyleContext.Provider>
  );
}

export function useMapStyle() {
  const ctx = useContext(MapStyleContext);
  if (!ctx) {
    throw new Error("useMapStyle must be used within a MapStyleProvider");
  }
  return ctx;
}
