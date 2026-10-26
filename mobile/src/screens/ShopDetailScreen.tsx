/**
 * Shop detail (AGENTS.md §5.5): full reason breakdown — which components
 * actually drove the score. Contributions come from the API; nothing is
 * recomputed client-side.
 */

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { RecommendationReason } from "../components/RecommendationReason";
import { ShopPhoto } from "../components/ShopPhoto";
import { PrimaryButton } from "../components/ui";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

type Props = NativeStackScreenProps<RootStackParamList, "ShopDetail">;

const COMPONENT_LABELS: { key: keyof Props["route"]["params"]["recommendation"]["contributions"]; label: string }[] = [
  { key: "content", label: "Matches your taste" },
  { key: "quality", label: "Rating quality" },
  { key: "context", label: "Fits your context" },
  { key: "collab", label: "Similar users" },
  { key: "distanceGate", label: "Distance factor" },
];

export function ShopDetailScreen({ route, navigation }: Props) {
  const { recommendation } = route.params;
  const { shop, reason, confidence, contributions, distanceMi } = recommendation;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ShopPhoto name={shop.name} shopId={shop.id} style={styles.hero} linkCredit />
      <Text style={styles.name}>{shop.name}</Text>
      <Text style={styles.meta}>
        ★ {Number(shop.rating).toFixed(1)} ({shop.ratingCount ?? shop.rating_count} reviews)
        · {shop.price} · {distanceMi} mi away
      </Text>

      <View style={styles.attrRow}>
        {shop.attrs.map((attr) => (
          <View key={attr} style={styles.attrChip}>
            <Text style={styles.attrText}>{attr.replaceAll("_", " ")}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Why this shop?</Text>
        <RecommendationReason reason={reason} confidence={confidence} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Score breakdown</Text>
        {COMPONENT_LABELS.map(({ key, label }) => {
          const value = contributions[key];
          return (
            <View key={key} style={styles.barRow}>
              <Text style={styles.barLabel}>{label}</Text>
              <View style={styles.barTrack}>
                <View
                  style={[styles.barFill, { width: `${Math.round(value * 100)}%` }]}
                />
              </View>
              <Text style={styles.barValue}>{value.toFixed(2)}</Text>
            </View>
          );
        })}
        <Text style={styles.breakdownNote}>
          These are the actual signals that ranked this shop for you — nothing
          hidden.
        </Text>
      </View>

      <PrimaryButton
        title="Been here? Add a review"
        onPress={() => navigation.navigate("Review", { shop })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { width: "100%", height: 200, borderRadius: radii.md, backgroundColor: colors.track },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  name: { fontFamily: fonts.semibold, fontSize: 24, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  attrRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  attrChip: {
    backgroundColor: colors.panel,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  attrText: { fontFamily: fonts.medium, fontSize: 12, color: colors.accentPressed },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  barRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  barLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    width: 130,
  },
  barTrack: {
    flex: 1,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.trackDot,
    overflow: "hidden",
  },
  barFill: { height: "100%", backgroundColor: colors.accent },
  barValue: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textMuted,
    width: 34,
    textAlign: "right",
  },
  breakdownNote: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textFaint,
    marginTop: spacing.xs,
  },
});
