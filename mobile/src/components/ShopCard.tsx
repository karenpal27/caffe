/**
 * Shop card for the Discover feed (prototype home-feed screenshot).
 * All copy comes from the API — the "why this?" text is never invented
 * client-side (AGENTS.md §5.3).
 */

import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Recommendation } from "../api/client";
import { colors, fonts, radii, spacing } from "../theme";
import { RecommendationReason } from "./RecommendationReason";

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
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.name} numberOfLines={1}>
            {shop.name}
          </Text>
          <Text style={styles.meta}>
            ★ {Number(shop.rating).toFixed(1)} ({shop.ratingCount ?? shop.rating_count}) ·{" "}
            {shop.price} · {distanceMi} mi
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable onPress={onSave} hitSlop={8} style={styles.actionButton}>
            <Text style={[styles.actionIcon, saved && styles.actionIconActive]}>
              {saved ? "♥" : "♡"}
            </Text>
          </Pressable>
          <Pressable onPress={onDismiss} hitSlop={8} style={styles.actionButton}>
            <Text style={styles.actionIcon}>✕</Text>
          </Pressable>
        </View>
      </View>
      <RecommendationReason reason={reason} confidence={confidence} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardPressed: { opacity: 0.85 },
  headerRow: { flexDirection: "row", alignItems: "flex-start" },
  titleBlock: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  actions: { flexDirection: "row", gap: spacing.sm },
  actionButton: { padding: spacing.xs },
  actionIcon: { fontSize: 18, color: colors.textFaint },
  actionIconActive: { color: colors.accent },
});
