import {
  Text,
  Form,
  Host,
  Section,
  TextField,
  Image,
  Button,
} from "@expo/ui/swift-ui";
import {
  frame,
  lineLimit,
  resizable,
  aspectRatio,
  clipShape,
} from "@expo/ui/swift-ui/modifiers";
import { Stack, router } from "expo-router";
import { ActivityIndicator, useColorScheme } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { createPin, uploadPinImage } from "@/features/pins/api";
import { usePins } from "@/features/pins/pins-provider";
import { useSelectedPin } from "@/features/map/selected-pin";
import { queryClient } from "@/lib/query-client";
import { TIMELINE_PINS_KEY } from "@/features/timeline/use-timeline-pins";

const FALLBACK_COORDINATE = { lat: -27.0965, lng: -52.6166 };

type PickedPhoto = {
  uri: string;
  base64: string;
  mimeType: string | null;
};

export default function NewPin() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { refetch } = usePins();
  const { selectPin } = useSelectedPin();

  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Read straight off the native fields via onTextChange (no string `value` prop
  // in this @expo/ui version); refs avoid re-rendering the SwiftUI Host on keystroke.
  const textRef = useRef("");
  const authorRef = useRef("");

  // Grab the device location once for the new pin.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          if (active) setCoords(FALLBACK_COORDINATE);
          return;
        }
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (active) {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        }
      } catch {
        if (active) setCoords(FALLBACK_COORDINATE);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset?.base64) return;
    setPhoto({
      uri: asset.uri,
      base64: asset.base64,
      mimeType: asset.mimeType ?? null,
    });
  };

  const submit = async () => {
    const text = textRef.current.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    try {
      const where = coords ?? FALLBACK_COORDINATE;
      let imageUrl: string | null = null;
      if (photo) {
        imageUrl = await uploadPinImage({
          base64: photo.base64,
          mimeType: photo.mimeType,
        });
      }
      const created = await createPin({
        lat: where.lat,
        lng: where.lng,
        text,
        author: authorRef.current.trim() || null,
        imageUrl,
      });
      // Make sure the new pin is in the list even if realtime is off, then
      // select it so the map flies to it once this sheet closes.
      await refetch();
      queryClient.invalidateQueries({ queryKey: TIMELINE_PINS_KEY });
      selectPin(created.id);
      router.back();
    } catch (err) {
      console.warn("[new-pin] create failed", err);
      setSubmitting(false);
    }
  };

  const textColor = isDark ? "#fff" : "#000";
  const footer = coords
    ? `lat: ${coords.lat.toFixed(5)}, lng: ${coords.lng.toFixed(5)}`
    : "Obtendo localização…";

  return (
    <>
      <Stack.Title style={{ color: textColor }}>Novo Pin</Stack.Title>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button
          variant="plain"
          icon={"photo.badge.plus"}
          onPress={pickPhoto}
        />
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        {submitting ? (
          // Render the spinner as a custom header item so it sits exactly where
          // the submit button was — Toolbar.Button is a native bar item and
          // can't host an ActivityIndicator, but Toolbar.View can.
          <Stack.Toolbar.View>
            <ActivityIndicator />
          </Stack.Toolbar.View>
        ) : (
          <Stack.Toolbar.Button
            variant="done"
            icon={"checkmark"}
            onPress={submit}
          />
        )}
      </Stack.Toolbar>

      {/* @expo/ui Form is greedy and collapses inside a matchContents/flex Host
          — give the Host an explicit height so the rows lay out. Grow it when a
          photo is present so the image section isn't clipped. */}
      <Host
        style={{ flex: 1, height: photo ? 520 : 220, paddingTop: insets.top }}
      >
        <Form>
          <Section>
            <TextField
              placeholder="Seu nome (opcional)"
              onTextChange={(v) => {
                authorRef.current = v;
              }}
            />
          </Section>
          <Section footer={<Text>{footer}</Text>}>
            <TextField
              axis="vertical"
              placeholder="O que está acontecendo? "
              onTextChange={(v) => {
                textRef.current = v;
              }}
              modifiers={[
                frame({ height: 80, alignment: "top" }),
                lineLimit(5),
              ]}
            />
          </Section>
          {photo ? (
            <Section title="Foto">
              <Image
                uiImage={photo.uri}
                modifiers={[
                  resizable(),
                  aspectRatio({ contentMode: "fill" }),
                  frame({ height: 200 }),
                  clipShape("roundedRectangle", 12),
                ]}
              />
              <Button
                role="destructive"
                systemImage="trash"
                label="Remover foto"
                onPress={() => setPhoto(null)}
              />
            </Section>
          ) : null}
        </Form>
      </Host>
    </>
  );
}
