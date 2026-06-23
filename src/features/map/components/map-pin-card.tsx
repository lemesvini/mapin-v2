import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { router } from "expo-router";
import type { Pin } from "@/features/pins/types";
import { usePins } from "@/features/pins/pins-provider";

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

/** "21 jun" for the current year, "21 jun 2025" otherwise. */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.getDate();
  const month = MONTHS_PT[d.getMonth()];
  const year = d.getFullYear();
  return year === new Date().getFullYear()
    ? `${day} ${month}`
    : `${day} ${month} ${year}`;
}

/** The `imageUrl` field holds both real images and Spotify/YouTube links. */
function isImageUrl(url: string): boolean {
  return /\.(jpe?g|png|gif|webp|heic|avif)(\?|$)/i.test(url);
}

/** Bare domain for the link chip, e.g. "open.spotify.com". */
function linkLabel(url: string): string {
  const match = url.match(/^https?:\/\/([^/]+)/i);
  return match ? match[1].replace(/^www\./, "") : url;
}

export function MapPinCard({
  pin,
  onClose,
}: {
  pin: Pin | null;
  onClose?: () => void;
}) {
  const isDark = useColorScheme() === "dark";
  const { commentCounts, likePin } = usePins();

  if (!pin) return null;

  const likes = pin.likesCount;
  const comments = commentCounts[pin.id] ?? 0;

  const c = {
    label: isDark ? "#FFFFFF" : "#11181C",
    secondary: isDark ? "#98989F" : "#6C6C70",
    fill: isDark ? "rgba(118,118,128,0.24)" : "rgba(118,118,128,0.12)",
    surface: isDark ? "rgba(28,28,30,0.94)" : "rgba(255,255,255,0.94)",
    border: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)",
    shadowOpacity: isDark ? 0.4 : 0.18,
  };

  const author = pin.author?.trim() || "anônimo";
  const initial = pin.author?.trim()?.[0]?.toUpperCase() ?? null;
  const text = pin.text.trim();
  const hasImage = pin.imageUrl != null && isImageUrl(pin.imageUrl);
  const hasLink = pin.imageUrl != null && !hasImage;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          shadowOpacity: c.shadowOpacity,
        },
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: c.fill }]}>
        {initial ? (
          <Text style={[styles.avatarText, { color: c.label }]}>{initial}</Text>
        ) : (
          <SymbolView name="person.fill" size={18} tintColor={c.secondary} />
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Text style={[styles.author, { color: c.label }]} numberOfLines={1}>
            {author}
          </Text>
          <Text style={[styles.meta, { color: c.secondary }]}>·</Text>
          <Text
            style={[styles.meta, { color: c.secondary }]}
            numberOfLines={1}
          >
            {formatDate(pin.createdAt)}
          </Text>
          {onClose ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              onPress={onClose}
              hitSlop={10}
              style={[styles.close, { backgroundColor: c.fill }]}
            >
              <SymbolView name="xmark" size={13} tintColor={c.label} />
            </Pressable>
          ) : null}
        </View>

        {text ? (
          <Text style={[styles.content, { color: c.label }]}>{text}</Text>
        ) : null}

        {hasImage ? (
          <Image
            source={{ uri: pin.imageUrl! }}
            style={[styles.image, { backgroundColor: c.fill }]}
            contentFit="cover"
            transition={150}
            cachePolicy="memory-disk"
          />
        ) : hasLink ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL(pin.imageUrl!)}
            style={[styles.linkChip, { backgroundColor: c.fill }]}
            hitSlop={6}
          >
            <SymbolView name="link" size={13} tintColor={c.secondary} />
            <Text
              style={[styles.linkText, { color: c.secondary }]}
              numberOfLines={1}
            >
              {linkLabel(pin.imageUrl!)}
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Curtir"
            onPress={() => likePin(pin.id)}
            hitSlop={8}
            style={styles.action}
          >
            <SymbolView name="heart.fill" size={16} tintColor="#FF375F" />
            {likes > 0 ? (
              <Text style={[styles.actionCount, { color: c.secondary }]}>
                {likes}
              </Text>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Comentários"
            onPress={() => router.push("/comments")}
            hitSlop={8}
            style={styles.action}
          >
            <SymbolView name="bubble.right" size={16} tintColor={c.secondary} />
            {comments > 0 ? (
              <Text style={[styles.actionCount, { color: c.secondary }]}>
                {comments}
              </Text>
            ) : null}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 4,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 17,
    fontWeight: "700",
  },
  body: {
    flex: 1,
    gap: 6,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  close: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginLeft: "auto",
    marginVertical: -4,
  },
  author: {
    fontSize: 15,
    fontWeight: "700",
    flexShrink: 1,
  },
  meta: {
    fontSize: 14,
  },
  content: {
    fontSize: 15,
    lineHeight: 20,
  },
  image: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: 14,
    marginTop: 2,
  },
  linkChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginTop: 2,
    maxWidth: "100%",
  },
  linkText: {
    fontSize: 13,
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    marginTop: 4,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionCount: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
