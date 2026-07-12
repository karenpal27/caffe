/**
 * The transparency chip — Caffe's differentiator (AGENTS.md §5.4).
 * Renders the server's reason verbatim plus a confidence indicator.
 * A recommendation without this visible is a bug, not a style choice.
 */

import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radii, spacing } from "../theme";

export function RecommendationReason({
  reason,
  confidence,
}: {
  reason: string;
  confidence: "getting_to_know_you" | "high";
}) {
  const highConfidence = confidence === "high";
  return (
    <View style={styles.container}>
      <View style={[styles.badge, highConfidence ? styles.badgeHigh : styles.badgeNew]}>
        <Text style={[styles.badgeText, highConfidence ? styles.badgeTextHigh : styles.badgeTextNew]}>
          {highConfidence ? "High confidence" : "Getting to know you"}
        </Text>
      </View>
      <Text style={styles.reason}>{reason}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  badge: {
    alignSelf: "flex-start",
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  badgeHigh: { backgroundColor: "#e8f1e8" },
  badgeNew: { backgroundColor: colors.panel },
  badgeText: { fontFamily: fonts.medium, fontSize: 11 },
  badgeTextHigh: { color: "#2d6a2f" },
  badgeTextNew: { color: colors.accentPressed },
  reason: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
});
