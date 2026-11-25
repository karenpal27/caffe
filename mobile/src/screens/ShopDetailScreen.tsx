/**
 * Shop detail (AGENTS.md §5.5): full reason breakdown — which components
 * actually drove the score. Contributions come from the API; nothing is
 * recomputed client-side.
 */

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, photoUri, type MyReview, type ShopReview } from "../api/client";
import { ReviewExtras } from "../components/ReviewExtras";
import { HowItWorksSheet } from "../components/HowItWorksSheet";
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
  const { shop, reason, confidence, contributions, distanceMi, details } = recommendation;
  const [howOpen, setHowOpen] = useState(false);
  // Your reviews of this shop (newest first), refreshed when you come back.
  const [myVisits, setMyVisits] = useState<MyReview[]>([]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getMyReviews()
        .then((r) => active && setMyVisits(r.reviews.filter((rev) => rev.shop_id === shop.id)))
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [shop.id]),
  );
  const latest = myVisits[0];

  // Everyone's reviews of this shop: 3 first, then 10 more per "Show more".
  const [reviews, setReviews] = useState<ShopReview[] | null>(null);
  const [reviewTotal, setReviewTotal] = useState(0);
  const [reviewAvg, setReviewAvg] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getShopReviews(shop.id, 3, 0)
        .then((r) => {
          if (!active) return;
          setReviews(r.reviews);
          setReviewTotal(r.total);
          setReviewAvg(r.averageRating);
        })
        .catch(() => active && setReviews([]));
      return () => {
        active = false;
      };
    }, [shop.id]),
  );
  const loadMoreReviews = async () => {
    if (!reviews) return;
    setLoadingMore(true);
    try {
      const r = await api.getShopReviews(shop.id, 10, reviews.length);
      setReviews([...reviews, ...r.reviews.filter((x) => !reviews.some((y) => y.id === x.id))]);
      setReviewTotal(r.total);
    } catch {
      // keep what's shown
    } finally {
      setLoadingMore(false);
    }
  };

  // "I don't really like this place" (explicit); a low rating also lands on the list.
  const [disliked, setDisliked] = useState<"explicit" | "low_rating" | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getDislikes()
        .then((d) => {
          if (!active) return;
          setDisliked(d.dislikes.find((x) => x.shop_id === shop.id)?.source ?? null);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [shop.id]),
  );
  const toggleDislike = async () => {
    const before = disliked;
    setDisliked(before ? null : "explicit");
    try {
      if (before) await api.undislikeShop(shop.id);
      else await api.dislikeShop(shop.id);
    } catch {
      setDisliked(before);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ShopPhoto name={shop.name} shopId={shop.id} style={styles.hero} linkCredit />
      <Text style={styles.name}>{shop.name}</Text>
      <Text style={styles.meta}>
        ★ {Number(shop.rating).toFixed(1)} ({shop.ratingCount ?? shop.rating_count} reviews)
        · {shop.price} · {distanceMi} mi away
      </Text>

      {details && details.knownFor.length > 0 && (
        <View style={styles.knownFor}>
          <Text style={styles.knownForLabel}>Known for</Text>
          <Text style={styles.knownForText}>{capitalize(details.knownFor.join(" · "))}</Text>
        </View>
      )}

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

      {details && details.matches.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Why it fits you</Text>
          {details.matches.map((m) => (
            <View key={m.phrase} style={styles.matchRow}>
              <Ionicons name="checkmark-circle" size={16} color={colors.accent} style={{ marginTop: 1 }} />
              <Text style={styles.matchText}>
                {capitalize(m.phrase)} <Text style={styles.matchBecause}>· {m.because}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>Score breakdown</Text>
          <Pressable
            onPress={() => setHowOpen(true)}
            hitSlop={10}
            accessibilityLabel="How you're being recommended"
            style={styles.infoButton}
          >
            <Ionicons name="information-circle-outline" size={20} color={colors.accent} />
            <Text style={styles.infoLabel}>How this works</Text>
          </Pressable>
        </View>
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

      <HowItWorksSheet visible={howOpen} onClose={() => setHowOpen(false)} />

      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>Reviews</Text>
          {reviewTotal > 0 && (
            <Text style={styles.reviewSummary}>
              {reviewAvg !== null ? `☕ ${reviewAvg.toFixed(1)} avg · ` : ""}
              {reviewTotal} {reviewTotal === 1 ? "review" : "reviews"}
            </Text>
          )}
        </View>
        {reviews === null ? (
          <ActivityIndicator color={colors.accent} />
        ) : reviews.length === 0 ? (
          <Text style={styles.breakdownNote}>No Caffe reviews yet. Be the first.</Text>
        ) : (
          reviews.map((rev, i) => (
            <View key={rev.id} style={[styles.reviewRow, i > 0 && styles.reviewDivider]}>
              <View style={styles.reviewHead}>
                <Text style={styles.reviewer} numberOfLines={1}>
                  {rev.mine ? "You" : `@${rev.reviewer}`}
                  <Text style={styles.reviewDate}>
                    {"  "}
                    {new Date(rev.visited_at ?? rev.created_at ?? rev.updated_at).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </Text>
                </Text>
                {rev.is_sample && <Text style={styles.samplePill}>Sample</Text>}
                <Text style={styles.reviewRating}>☕ {rev.rating}/10</Text>
              </View>
              {rev.photo_url && <Image source={{ uri: photoUri(rev.photo_url) }} style={styles.reviewPhoto} />}
              <ReviewExtras items={rev.items} orderText={rev.order_text} amenities={rev.amenities} />
              {rev.note && <Text style={styles.reviewNote}>{rev.note}</Text>}
            </View>
          ))
        )}
        {reviews !== null && reviews.length < reviewTotal && (
          <Pressable onPress={() => void loadMoreReviews()} disabled={loadingMore} style={styles.moreReviews} hitSlop={6}>
            <Text style={styles.moreReviewsText}>
              {loadingMore ? "Loading…" : `Show more (${reviewTotal - reviews.length} more)`}
            </Text>
            {!loadingMore && <Ionicons name="chevron-down" size={16} color={colors.accent} />}
          </Pressable>
        )}
      </View>

      <PrimaryButton
        title={latest ? "Went again? Add another review" : "Been here? Add a review"}
        onPress={() => navigation.navigate("Review", { shop })}
      />
      {latest && (
        <Pressable
          onPress={() => navigation.navigate("Review", { shop, reviewId: latest.id })}
          hitSlop={8}
          style={styles.editReview}
        >
          <Ionicons name="create-outline" size={16} color={colors.accent} />
          <Text style={styles.editReviewText}>
            Edit your {myVisits.length > 1 ? "latest " : ""}review (☕ {latest.rating}/10)
          </Text>
        </Pressable>
      )}

      <Pressable onPress={() => void toggleDislike()} hitSlop={8} style={styles.dislike}>
        <Ionicons
          name={disliked ? "thumbs-down" : "thumbs-down-outline"}
          size={16}
          color={disliked ? colors.danger : colors.textMuted}
        />
        <Text style={[styles.dislikeText, disliked && { color: colors.danger }]}>
          {disliked === "low_rating"
            ? "You rated this under 5, so it won't be recommended · Show again"
            : disliked
              ? "You don't like this place, so it won't be recommended · Undo"
              : "I don't really like this place"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const capitalize = (t: string) => (t.length > 0 ? t[0]!.toUpperCase() + t.slice(1) : t);

const styles = StyleSheet.create({
  reviewSummary: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  reviewRow: { gap: 2, paddingVertical: spacing.sm },
  reviewDivider: { borderTopWidth: 1, borderTopColor: colors.track },
  reviewHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  reviewer: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  reviewDate: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint },
  reviewRating: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent },
  samplePill: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.textMuted,
    backgroundColor: colors.track,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  reviewPhoto: { width: "100%", height: 160, borderRadius: radii.md, marginTop: spacing.xs, backgroundColor: colors.track },
  reviewNote: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },
  moreReviews: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingTop: spacing.sm },
  moreReviewsText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent },
  dislike: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: spacing.sm },
  dislikeText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted, textAlign: "center", flexShrink: 1 },
  editReview: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: spacing.xs },
  editReviewText: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
  knownFor: { backgroundColor: colors.panel, borderRadius: radii.md, padding: spacing.md, gap: 2 },
  knownForLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.accentPressed, textTransform: "uppercase", letterSpacing: 0.5 },
  knownForText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  matchRow: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  matchText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text, lineHeight: 20 },
  matchBecause: { fontFamily: fonts.regular, color: colors.textMuted },
  cardTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  infoButton: { flexDirection: "row", alignItems: "center", gap: 4 },
  infoLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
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
