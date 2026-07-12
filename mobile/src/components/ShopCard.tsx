/**
 * Photo-forward shop card mimicking the prototype home feed
 * (design-reference/screenshots/home-feed.png): big image, name + meta,
 * star line, then the transparency chip. Copy comes from the API only.
 *
 * Images are PLACEHOLDERS (coffee-tagged stock, deterministic per shop)
 * until the Google Places integration lands and provides real photos.
 */

import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { Recommendation } from "../api/client";
import { colors, fonts, radii, spacing } from "../theme";
import { RecommendationReason } from "./RecommendationReason";

export function placeholderPhoto(shopId: string): string {
  // Deterministic per shop so the same shop always shows the same photo.
  let hash = 0;
  for (const ch of shopId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `https://loremflickr.com/640/420/coffee,cafe?lock=${hash % 1000}`;
}

export function ShopCard({
  recommendation,
  onPress,
  onSave,
  onDismiss,
  saved,
}: {
  recommendation: Recommendation;
  onPress: () => void;
  onSave: () => void;
  onDismiss: () => void;
  saved: boolean;
}) {
  const { shop, distanceMi, reason, confidence } = recommendation;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      <View>
        <Image source={{ uri: placeholderPhoto(shop.id) }} style={styles.photo} />
        <Pressable onPress={onSave} hitSlop={8} style={styles.saveOverlay}>
          <Text style={[styles.saveIcon, saved && styles.saveIconActive]}>
            {saved ? "♥" : "♡"}
          </Text>
        </Pressable>
      </View>
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.name} numberOfLines={1}>
              {shop.name}
            </Text>
            <Text style={styles.meta}>
              ★ {Number(shop.rating).toFixed(1)}{" "}
              <Text style={styles.metaMuted}>
                {shop.ratingCount ?? shop.rating_count} reviews · {shop.price} · {distanceMi} mi
              </Text>
            </Text>
          </View>
          <Pressable onPress={onDismiss} hitSlop={8} style={styles.dismissButton}>
            <Text style={styles.dismissIcon}>✕</Text>
          </Pressable>
        </View>
        <RecommendationReason reason={reason} confidence={confidence} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardPressed: { opacity: 0.9 },
  photo: { width: "100%", height: 190, backgroundColor: colors.track },
  saveOverlay: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  saveIcon: { fontSize: 17, color: colors.textMuted },
  saveIconActive: { color: colors.accent },
  body: { padding: spacing.md, gap: spacing.sm },
  headerRow: { flexDirection: "row", alignItems: "flex-start" },
  titleBlock: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  meta: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  metaMuted: { fontFamily: fonts.regular, color: colors.textMuted },
  dismissButton: { padding: spacing.xs },
  dismissIcon: { fontSize: 15, color: colors.textFaint },
});
