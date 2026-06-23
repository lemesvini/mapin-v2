import {
  FlatList,
  Pressable,
  Text,
  View,
  useColorScheme,
  type ListRenderItem,
  type NativeSyntheticEvent,
  type TextInputFocusEventData,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback, useState } from "react";
import { SymbolView } from "expo-symbols";
import { Stack, router } from "expo-router";
import { TimelinePinCard } from "@/features/timeline/components/timeline-pin-card";
import { usePinSearch } from "@/features/search/use-pin-search";
import { useSelectedPin } from "@/features/map/selected-pin";
import type { Pin } from "@/features/pins/types";

export default function Search() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { selectPin } = useSelectedPin();
  const [query, setQuery] = useState("");
  const results = usePinSearch(query);

  const mutedColor = isDark ? "#98989F" : "#6C6C70";
  const trimmed = query.trim();
  const hasQuery = trimmed.length > 0;
  const textColor = isDark ? "#fff" : "#000";

  const renderItem = useCallback<ListRenderItem<Pin>>(
    ({ item }) => (
      <Pressable
        onPress={() => {
          selectPin(item.id);
          router.back();
        }}
      >
        <TimelinePinCard pin={item} />
      </Pressable>
    ),
    [selectPin],
  );

  const onChangeText = useCallback(
    (e: NativeSyntheticEvent<TextInputFocusEventData>) => {
      setQuery(e.nativeEvent.text);
    },
    [],
  );

  return (
    <>
      {/* Native search field; the slot below relocates it into the
          liquid-glass bottom toolbar on iOS 26+. */}
      <Stack.Title style={{ color: textColor }}>Buscar</Stack.Title>

      <Stack.SearchBar
        placeholder="Buscar por autor ou conteúdo"
        autoCapitalize="none"
        onChangeText={onChangeText}
      />
      <Stack.Toolbar placement="bottom">
        <Stack.Toolbar.SearchBarSlot />
      </Stack.Toolbar>

      {!hasQuery ? (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            paddingHorizontal: 32,
          }}
        >
          <SymbolView name="magnifyingglass" size={42} tintColor={mutedColor} />
          <Text
            style={{ color: mutedColor, fontSize: 15, textAlign: "center" }}
          >
            Busque por autor ou conteúdo
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(pin) => pin.id}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={10}
          windowSize={11}
          removeClippedSubviews
          ListEmptyComponent={
            <View
              style={{
                paddingTop: 48,
                alignItems: "center",
                paddingHorizontal: 32,
              }}
            >
              <Text
                style={{
                  color: mutedColor,
                  fontSize: 15,
                  textAlign: "center",
                }}
              >
                Nenhum resultado para “{trimmed}”.
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 16,
            paddingTop: insets.top,
          }}
        />
      )}
    </>
  );
}
