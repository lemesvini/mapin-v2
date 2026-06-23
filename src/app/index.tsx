import { Stack, router } from "expo-router";
import { Image, Pressable, View } from "react-native";
import Mapbox from "@rnmapbox/maps";
import * as Location from "expo-location";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMapStyle } from "@/features/map-style";
import { MapPinCard } from "@/features/map/components/map-pin-card";
import { MapPins } from "@/features/map/components/map-pins";
import { useSelectedPin } from "@/features/map/selected-pin";
import { usePins } from "@/features/pins/pins-provider";
import { AnimatedNewPinIcon } from "@/components/splash-to-pin";

const FALLBACK_COORDINATE: [number, number] = [-52.6166, -27.0965];

export default function Index() {
  const cameraRef = useRef<ComponentRef<typeof Mapbox.Camera>>(null);
  const { style, terrain3D } = useMapStyle();
  const insets = useSafeAreaInsets();
  const { selectedPinId, clearPin } = useSelectedPin();
  const { pins } = usePins();

  // Resolve the live pin from the id so the card reflects realtime updates
  // (e.g. an incoming like count) while it's open.
  const selectedPin = useMemo(
    () => pins.find((p) => p.id === selectedPinId) ?? null,
    [pins, selectedPinId],
  );

  const flyInTo = (coordinate: [number, number]) => {
    cameraRef.current?.setCamera({
      centerCoordinate: coordinate,
      zoomLevel: 20,
      pitch: 80,
      heading: 343, // -17° bearing, matching the reference map
      animationDuration: 2500,
      animationMode: "flyTo",
    });
  };

  useEffect(() => {
    async function getCurrentLocation() {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        flyInTo(FALLBACK_COORDINATE);
        return;
      }

      const position = await Location.getCurrentPositionAsync({});
      flyInTo([position.coords.longitude, position.coords.latitude]);
    }

    getCurrentLocation();
  }, []);

  // Fly the camera when a pin is selected, or when a just-created pin first
  // arrives (coords go undefined → value). Depending on lat/lng instead of the
  // pin object means realtime like-count updates don't re-trigger the flight.
  useEffect(() => {
    if (selectedPin) {
      flyInTo([selectedPin.lng, selectedPin.lat]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPinId, selectedPin?.lat, selectedPin?.lng]);

  return (
    <>
      {/* {!selectedPin && ( */}
      <>
        {!selectedPin && (
          <Stack.Toolbar placement="left">
            {/* <Stack.Toolbar.Button
              icon="gear"
              separateBackground
              onPress={() => router.push("/map-style")}
            /> */}
            <Stack.Toolbar.Menu icon="gear">
              <Stack.Toolbar.MenuAction
                onPress={() => router.push("/map-style")}
                icon={"map"}
              >
                Estilos de mapa
              </Stack.Toolbar.MenuAction>
              <Stack.Toolbar.MenuAction
                onPress={() => router.push("/about")}
                icon={"info.bubble"}
              >
                Sobre o Mapin
              </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
          </Stack.Toolbar>
        )}

        <Stack.Toolbar>
          {/* <Stack.Toolbar.Button
              icon={"square.stack.3d.up"}
              separateBackground
              onPress={() => router.push("/map-style")}
            /> */}
          <Stack.Toolbar.Button
            icon={"magnifyingglass"}
            separateBackground
            onPress={() => {
              clearPin();
              router.push("/search");
            }}
          />

          <Stack.Toolbar.View separateBackground>
            <Pressable
              onPress={() => {
                clearPin();
                router.push("/new-pin");
              }}
              style={{
                width: 70,
                height: 70,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <AnimatedNewPinIcon>
                <Image
                  source={require("../../assets/button-icon.png")}
                  style={{ width: 55, height: 55 }}
                  resizeMode="contain"
                />
              </AnimatedNewPinIcon>
            </Pressable>
          </Stack.Toolbar.View>
          <Stack.Toolbar.Button
            separateBackground
            icon={"house"}
            onPress={() => {
              clearPin();
              router.push("/timeline");
            }}
          >
            {/* Ver Pins */}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      </>
      {/* )} */}
      <View style={{ flex: 1 }}>
        <Mapbox.MapView
          scaleBarEnabled={false}
          logoEnabled={false}
          attributionEnabled={false}
          projection="globe"
          style={{ flex: 1 }}
          styleURL={style.url}
        >
          {terrain3D && (
            <Mapbox.RasterDemSource
              id="terrain-dem"
              url="mapbox://mapbox.terrain-rgb"
              tileSize={514}
            >
              <Mapbox.Terrain
                style={{ exaggeration: 2 }}
                sourceID="terrain-dem"
              />
            </Mapbox.RasterDemSource>
          )}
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
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: insets.top + 8,
            left: 16,
            right: 16,
            borderRadius: 18,
            shadowOpacity: 0.12,
            shadowRadius: 8,
          }}
        >
          <MapPinCard pin={selectedPin} onClose={clearPin} />
        </View>
      </View>
    </>
  );
}
