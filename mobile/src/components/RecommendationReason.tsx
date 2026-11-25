/**
 * The transparency chip — Caffe's differentiator (AGENTS.md §5.4).
 * Renders the server's reason verbatim plus a confidence indicator.
 * A recommendation without this visible is a bug, not a style choice.
 *
 * Four confidence levels (server: explain.ts confidenceFor), each with its own
 * color and a 1–4 dot meter so the difference reads at a glance. The level
 * mostly reflects how much the user has used Caffe; a pick that's clearly
 * weaker than their best matches shows one level lower.
 */

import { StyleSheet, Text, View } from "react-native";
import type { Confidence } from "../api/client";
import { colors, fonts, radii, spacing } from "../theme";

export const CONFIDENCE_INFO: Record<
  Confidence,
  { label: string; meaning: string; level: 1 | 2 | 3 | 4; bg: string; fg: string }
> = {
  getting_to_know_you: {
    label: "Getting to know you",
    meaning: "Based mostly on your quiz answers. You've tapped, saved, dismissed or reviewed shops fewer than 3 times.",
    level: 1,
    bg: colors.panel,
    fg: colors.accentPressed,
  },
  learning: {
    label: "Learning your taste",
    meaning: "Your quiz plus a little of what you've done in Caffe (3 to 6 taps, saves, dismissals or reviews).",
    level: 2,
    bg: "#f6ecd9",
    fg: "#8a5a12",
  },
  fairly_confident: {
    label: "Fairly confident",
    meaning: "Caffe has a good picture of your taste (7 to 14 taps, saves, dismissals or reviews).",
    level: 3,
    bg: "#e6efe2",
    fg: "#3f6a33",
  },
  high: {
    label: "High confidence",
    meaning: "Lots of your own activity backs this up (15 or more taps, saves, dismissals or reviews).",
    level: 4,
    bg: "#dcebdc",
    fg: "#245c26",
  },
};

export function RecommendationReason({
  reason,
  confidence,
}: {
  reason: string;
  confidence: Confidence;
}) {
  const info = CONFIDENCE_INFO[confidence] ?? CONFIDENCE_INFO.getting_to_know_you;
  return (
    <View style={styles.container}>
      <View
        style={[styles.badge, { backgroundColor: info.bg }]}
        accessibilityLabel={`${info.label}, ${info.level} of 4`}
      >
        <View style={styles.meter}>
          {[1, 2, 3, 4].map((n) => (
            <View
              key={n}
              style={[styles.dot, { backgroundColor: n <= info.level ? info.fg : "rgba(0,0,0,0.12)" }]}
            />
          ))}
        </View>
        <Text style={[styles.badgeText, { color: info.fg }]}>{info.label}</Text>
      </View>
      <Text style={styles.reason}>{reason}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  meter: { flexDirection: "row", gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  badgeText: { fontFamily: fonts.medium, fontSize: 11 },
  reason: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
});
