import Mapbox from "@rnmapbox/maps";

export default function WorldMap() {
  return (
    <Mapbox.MapView
      scaleBarEnabled={false}
      style={{ flex: 1 }}
      styleURL={Mapbox.StyleURL.Light}
    >
      <Mapbox.RasterDemSource
        id="terrain-dem"
        url="mapbox://mapbox.terrain-rgb"
        tileSize={514}
      >
        <Mapbox.Terrain style={{ exaggeration: 1.5 }} sourceID="terrain-dem" />
      </Mapbox.RasterDemSource>
      {/* <Mapbox.StyleImport
                    id="basemap"
                    existing
                    config={{ lightPreset: "dusk" }}
                  /> */}
      <Mapbox.Camera
        zoomLevel={12}
        pitch={60}
        heading={30}
        // centerCoordinate={centerCoordinate}
      />
    </Mapbox.MapView>
  );
}
