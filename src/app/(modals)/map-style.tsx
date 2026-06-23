import { router, Stack } from "expo-router";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Host, Toggle } from "@expo/ui/swift-ui";
import { MAP_STYLES, useMapStyle, type MapStyle } from "@/features/map-style";

const ACCENT = "#0A84FF";

/** Build a Mapbox Static Images API thumbnail URL for a given style. */
function previewUrl(option: MapStyle): string {
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? "";
  // The Standard (v3) styles ("standard" and "standard-satellite") aren't
  // rendered by the Static Images API (they return a near-empty image), so
  // swap in classic styles as stand-in thumbnails. Plain classic styles render
  // directly.
  const stylePath =
    option.id === "standard"
      ? "mapbox/streets-v11"
      : option.id === "satellite"
        ? "mapbox/satellite-streets-v11"
        : option.url.replace("mapbox://styles/", "");
  // Tilt the 3D-capable modes; keep the flat ones top-down so cards differ.
  const pitch = option.id === "standard" || option.id === "satellite" ? 55 : 0;
  const bearing = pitch ? 18 : 0;
  // Centered on Chapecó, SC.
  const camera = `-52.6166,-27.0965,15.5,${bearing},${pitch}`;
  return `https://api.mapbox.com/styles/v1/${stylePath}/static/${camera}/300x220@2x?access_token=${token}&attribution=false&logo=false`;
}

export default function MapStyleModal() {
  const { style, setStyleId, terrain3D, setTerrain3D } = useMapStyle();
  const isDark = useColorScheme() === "dark";

  const c = {
    label: isDark ? "#FFFFFF" : "#11181C",
    secondary: isDark ? "#98989F" : "#6C6C70",
    fill: isDark ? "rgba(118,118,128,0.24)" : "rgba(118,118,128,0.12)",
  };

  return (
    <>
      <View style={styles.container}>
        <View style={styles.header}>
          {/* <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={() => router.back()}
            style={[styles.closeButton, { backgroundColor: c.fill }]}
            hitSlop={8}
          >
            <SymbolView name="xmark" size={15} tintColor={c.secondary} />
          </Pressable> */}
          <Text style={[styles.title, { color: c.label }]}>
            Configurar Mapa
          </Text>
          <View style={styles.closeButton} />
        </View>
        {/* Preview cards — must stay RN: SwiftUI Image can't load remote URLs.
          Fixed height + flexGrow:0 so the row can't stretch vertically. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.cardsScroll}
          contentContainerStyle={styles.cardsRow}
        >
          {MAP_STYLES.map((option) => {
            const selected = option.id === style.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setStyleId(option.id)}
                style={styles.card}
              >
                <View
                  style={[
                    styles.thumbFrame,
                    { borderColor: selected ? ACCENT : "transparent" },
                  ]}
                >
                  <Image
                    source={{ uri: previewUrl(option) }}
                    style={[styles.thumb, { backgroundColor: option.swatch }]}
                    contentFit="cover"
                    transition={150}
                    cachePolicy="memory-disk"
                  />
                </View>
                <Text
                  style={[
                    styles.cardLabel,
                    { color: selected ? ACCENT : c.label },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {/* Options — RN row so it has an intrinsic height the fitToContents
          sheet can measure. Keep the native SwiftUI Toggle (liquid glass) in a
          tiny matchContents Host; a bare Toggle isn't greedy like Form, so it
          measures correctly. */}
        <View style={[styles.optionRow, { backgroundColor: c.fill }]}>
          <Text style={[styles.optionLabel, { color: c.label }]}>
            Relevo 3D
          </Text>
          <Host matchContents colorScheme={isDark ? "dark" : "light"}>
            <Toggle isOn={terrain3D} onIsOnChange={setTerrain3D} />
          </Host>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 24,
    paddingBottom: 16,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  cardsScroll: {
    flexGrow: 0,
    // paddingTop: 66,
    // marginBottom: 18,
    height: 152,
  },
  cardsRow: {
    gap: 14,
    paddingHorizontal: 16,
    alignItems: "flex-start",
  },
  card: {
    alignItems: "center",
    gap: 8,
  },
  thumbFrame: {
    borderRadius: 18,
    borderWidth: 3,
    padding: 2,
  },
  thumb: {
    width: 150,
    height: 110,
    borderRadius: 13,
  },
  cardLabel: {
    fontSize: 15,
    fontWeight: "600",
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    paddingLeft: 16,
    paddingRight: 12,
    minHeight: 50,
    borderRadius: 12,
  },
  optionLabel: {
    fontSize: 17,
  },
});
