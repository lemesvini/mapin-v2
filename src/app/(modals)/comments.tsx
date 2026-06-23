import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";
import { Stack } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSelectedPin } from "@/features/map/selected-pin";
import { createComment, fetchComments } from "@/features/pins/api";
import {
  mapCommentRow,
  type CommentRow,
  type PinComment,
} from "@/features/pins/types";

const MONTHS_PT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.getDate();
  const month = MONTHS_PT[d.getMonth()];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${month} · ${hh}:${mm}`;
}

export default function Comments() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { selectedPinId } = useSelectedPin();
  const listRef = useRef<FlatList<PinComment>>(null);

  const [comments, setComments] = useState<PinComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const [sending, setSending] = useState(false);

  const c = {
    label: isDark ? "#FFFFFF" : "#11181C",
    secondary: isDark ? "#98989F" : "#6C6C70",
    fill: isDark ? "rgba(118,118,128,0.24)" : "rgba(118,118,128,0.12)",
    border: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)",
    field: isDark ? "rgba(118,118,128,0.18)" : "rgba(118,118,128,0.10)",
    accent: "#0A84FF",
  };

  // Add a comment to local state, deduping by id (our own send and the realtime
  // echo carry the same client-generated id).
  const upsert = useCallback((incoming: PinComment) => {
    setComments((prev) =>
      prev.some((x) => x.id === incoming.id) ? prev : [...prev, incoming],
    );
  }, []);

  // Initial load + realtime subscription scoped to this pin.
  useEffect(() => {
    if (!selectedPinId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const rows = await fetchComments(selectedPinId);
        if (active) setComments(rows);
      } catch (err) {
        console.warn("[comments] load failed", err);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const channel = supabase
      .channel(`comments-${selectedPinId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "comments",
          filter: `pin_id=eq.${selectedPinId}`,
        },
        (payload) => upsert(mapCommentRow(payload.new as CommentRow)),
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [selectedPinId, upsert]);

  const send = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || !selectedPinId || sending) return;
    setSending(true);
    try {
      const created = await createComment(selectedPinId, {
        text: trimmed,
        author: author.trim() || null,
      });
      upsert(created);
      setText("");
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
    } catch (err) {
      console.warn("[comments] send failed", err);
    } finally {
      setSending(false);
    }
  }, [text, author, selectedPinId, sending, upsert]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, paddingTop: insets.top + 16 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Title style={{ color: c.label }}>Comentários</Stack.Title>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={comments}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const name = item.author?.trim() || "anônimo";
            const initial = item.author?.trim()?.[0]?.toUpperCase() ?? null;
            return (
              <View style={styles.row}>
                <View style={[styles.avatar, { backgroundColor: c.fill }]}>
                  {initial ? (
                    <Text style={[styles.avatarText, { color: c.label }]}>
                      {initial}
                    </Text>
                  ) : (
                    <SymbolView
                      name="person.fill"
                      size={15}
                      tintColor={c.secondary}
                    />
                  )}
                </View>
                <View style={styles.bubbleBody}>
                  <View style={styles.headerRow}>
                    <Text
                      style={[styles.author, { color: c.label }]}
                      numberOfLines={1}
                    >
                      {name}
                    </Text>
                    <Text style={[styles.when, { color: c.secondary }]}>
                      {formatWhen(item.createdAt)}
                    </Text>
                  </View>
                  <Text style={[styles.commentText, { color: c.label }]}>
                    {item.text}
                  </Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: c.secondary, fontSize: 15 }}>
                Seja o primeiro a comentar.
              </Text>
            </View>
          }
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 16,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      )}

      <View
        style={[
          styles.composer,
          { borderTopColor: c.border, paddingBottom: insets.bottom + 8 },
        ]}
      >
        <TextInput
          value={author}
          onChangeText={setAuthor}
          placeholder="Seu nome (opcional)"
          placeholderTextColor={c.secondary}
          style={[
            styles.authorField,
            { backgroundColor: c.field, color: c.label },
          ]}
          returnKeyType="next"
        />
        <View style={styles.sendRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Adicione um comentário…"
            placeholderTextColor={c.secondary}
            style={[
              styles.textField,
              { backgroundColor: c.field, color: c.label },
            ]}
            multiline
            onSubmitEditing={send}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar comentário"
            onPress={send}
            disabled={!text.trim() || sending}
            style={[
              styles.sendButton,
              {
                backgroundColor: c.accent,
                opacity: !text.trim() || sending ? 0.4 : 1,
              },
            ]}
          >
            {sending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <SymbolView name="arrow.up" size={18} tintColor="#fff" />
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  row: { flexDirection: "row", gap: 10, marginBottom: 18 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 15, fontWeight: "700" },
  bubbleBody: { flex: 1, gap: 3 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  author: { fontSize: 14, fontWeight: "700", flexShrink: 1 },
  when: { fontSize: 12 },
  commentText: { fontSize: 15, lineHeight: 20 },
  composer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  authorField: {
    height: 38,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  sendRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  textField: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
