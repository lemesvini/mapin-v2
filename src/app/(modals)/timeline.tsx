import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
  useColorScheme,
  type ListRenderItem,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback } from "react";
import { TimelinePinCard } from "@/features/timeline/components/timeline-pin-card";
import { useTimelinePins } from "@/features/timeline/use-timeline-pins";
import { useSelectedPin } from "@/features/map/selected-pin";
import type { Pin } from "@/features/pins/types";
import { Stack, router } from "expo-router";

export default function Timeline() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { selectPin } = useSelectedPin();
  const {
    pins,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    error,
  } = useTimelinePins();

  const textColor = isDark ? "#fff" : "#000";
  const mutedColor = isDark ? "#98989F" : "#6C6C70";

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

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <>
      <Stack.Title style={{ color: textColor }}>Pins</Stack.Title>
      {isLoading ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator />
        </View>
      ) : error && pins.length === 0 ? (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <Text style={{ color: mutedColor, fontSize: 15 }}>
            Não foi possível carregar os pins.
          </Text>
          <Pressable onPress={() => refetch()} hitSlop={8}>
            <Text
              style={{ color: "#ff7c7c", fontSize: 15, fontWeight: "600" }}
            >
              Tentar de novo
            </Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={pins}
          keyExtractor={(pin) => pin.id}
          renderItem={renderItem}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.5}
          initialNumToRender={10}
          windowSize={11}
          removeClippedSubviews
          ListEmptyComponent={
            <View style={{ paddingTop: 48, alignItems: "center" }}>
              <Text style={{ color: mutedColor, fontSize: 15 }}>
                Nenhum pin ainda.
              </Text>
            </View>
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <View style={{ paddingVertical: 20 }}>
                <ActivityIndicator />
              </View>
            ) : null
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
