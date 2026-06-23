import { Stack } from "expo-router";
import Mapbox from "@rnmapbox/maps";
import { QueryClientProvider } from "@tanstack/react-query";
import { MapStyleProvider } from "@/features/map-style";
import { SelectedPinProvider } from "@/features/map/selected-pin";
import { PinsProvider } from "@/features/pins/pins-provider";
import { queryClient } from "@/lib/query-client";
import { SplashToPinProvider } from "@/components/splash-to-pin";

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? null);

export default function RootLayout() {
  return (
    <MapStyleProvider>
      <SelectedPinProvider>
        <QueryClientProvider client={queryClient}>
          <PinsProvider>
            <SplashToPinProvider>
              <Stack>
                <Stack.Header transparent />
                <Stack.Screen name="index" options={{ title: "" }} />
                <Stack.Screen
                  name="(modals)/map-style"
                  options={{
                    title: "Configurar Mapa",
                    headerShown: false,
                    presentation: "formSheet",
                    sheetAllowedDetents: "fitToContents",
                    sheetGrabberVisible: true,
                  }}
                />
                <Stack.Screen
                  name="(modals)/about"
                  options={{
                    title: "Sobre o Mapin",
                    headerShown: false,
                    presentation: "formSheet",
                    sheetAllowedDetents: "fitToContents",
                    sheetGrabberVisible: true,
                  }}
                />
                <Stack.Screen
                  name="(modals)/timeline"
                  options={{
                    title: "Pins",
                    headerShown: true,
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.95, 1],
                    sheetGrabberVisible: true,
                  }}
                />
                <Stack.Screen
                  name="(modals)/search"
                  options={{
                    title: "Buscar",
                    headerShown: true,
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.95, 1],
                    sheetGrabberVisible: true,
                  }}
                />
                <Stack.Screen
                  name="(modals)/new-pin"
                  options={{
                    title: "Novo Pin",
                    headerShown: true,
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.95],
                    sheetGrabberVisible: true,
                  }}
                />
                <Stack.Screen
                  name="(modals)/comments"
                  options={{
                    title: "Comentários",
                    headerShown: true,
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.95, 1],
                    sheetGrabberVisible: true,
                  }}
                />
              </Stack>
            </SplashToPinProvider>
          </PinsProvider>
        </QueryClientProvider>
      </SelectedPinProvider>
    </MapStyleProvider>
  );
}
