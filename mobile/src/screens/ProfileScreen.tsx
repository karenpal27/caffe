/**
 * Profile — Beli/Instagram-style: avatar, handle, stats row
 * (reviews / saved / avg rating), then the user's review cards with
 * photos, then account actions.
 */

import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, photoUri, type MyReview } from "../api/client";
import { ReviewExtras } from "../components/ReviewExtras";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

export function ProfileScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Profile">>();
  const [reviews, setReviews] = useState<MyReview[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [username, setUsername] = useState<string | null>(null);
  const [memberSince, setMemberSince] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api.getMyReviews().then((r) => active && setReviews(r.reviews)).catch(() => {});
      api.getSavedShops().then((r) => active && setSavedCount(r.shops.length)).catch(() => {});
      api
        .getMe()
        .then((me) => {
          if (!active) return;
          setUsername(me.username);
          setMemberSince(
            new Date(me.createdAt).toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            }),
          );
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  /**
   * Opens the review screen inside the Profile tab (so Back returns here):
   * with reviewId to edit that review, without it to add another visit.
   */
  const openReview = async (review: MyReview, mode: "edit" | "another") => {
    try {
      const { shop } = await api.getShop(review.shop_id);
      navigation.navigate("Review", mode === "edit" ? { shop, reviewId: review.id } : { shop });
    } catch {
      // shop fetch failed; nothing to open
    }
  };

  const handle = username ? `@${username}` : "";
  const initial = (username?.[0] ?? "c").toUpperCase();
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : "—";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <FlatList
        data={reviews}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <Pressable
              onPress={() => navigation.navigate("Settings")}
              hitSlop={10}
              style={styles.settingsButton}
            >
              <Ionicons name="settings-outline" size={22} color={colors.textSecondary} />
            </Pressable>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <Text style={styles.handle}>{handle}</Text>
            {memberSince && <Text style={styles.since}>Sipping since {memberSince}</Text>}

            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{reviews.length}</Text>
                <Text style={styles.statLabel}>Reviews</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <Text style={styles.statValue}>{savedCount}</Text>
                <Text style={styles.statLabel}>Saved</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <Text style={styles.statValue}>{avgRating}</Text>
                <Text style={styles.statLabel}>Avg ☕</Text>
              </View>
            </View>

            <Text style={styles.sectionHeading}>My reviews</Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            No reviews yet — rate a shop from the + tab or your saved list.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.reviewCard, pressed && { opacity: 0.85 }]}
            onPress={() => void openReview(item, "edit")}
          >
            {item.photo_url && (
              <Image source={{ uri: photoUri(item.photo_url) }} style={styles.reviewPhoto} />
            )}
            <View style={styles.reviewBody}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewShop} numberOfLines={1}>
                  {item.shop_name}
                </Text>
                <Text style={styles.reviewRating}>☕ {item.rating}/10</Text>
              </View>
              {item.visited_at && (
                <Text style={styles.reviewMeta}>
                  Visited {new Date(item.visited_at).toLocaleDateString()}
                </Text>
              )}
              <ReviewExtras items={item.items} orderText={item.order_text} amenities={item.amenities} />
              {item.note && <Text style={styles.reviewNote}>{item.note}</Text>}
              <View style={styles.cardActions}>
                <Pressable
                  onPress={() => void openReview(item, "another")}
                  hitSlop={8}
                  style={styles.cardAction}
                >
                  <Ionicons name="add-circle-outline" size={16} color={colors.accent} />
                  <Text style={styles.cardActionText}>Add another visit</Text>
                </Pressable>
                <Pressable
                  onPress={() => void openReview(item, "edit")}
                  hitSlop={8}
                  style={styles.cardAction}
                >
                  <Ionicons name="create-outline" size={16} color={colors.accent} />
                  <Text style={styles.cardActionText}>Edit</Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  headerBlock: { alignItems: "center", paddingTop: spacing.lg, gap: spacing.xs },
  settingsButton: { position: "absolute", right: 0, top: spacing.lg, zIndex: 1 },
  cardActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: spacing.lg,
    marginTop: spacing.xs,
  },
  cardAction: { flexDirection: "row", alignItems: "center", gap: 4 },
  cardActionText: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 34, color: "#ffffff" },
  handle: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text, marginTop: spacing.sm },
  since: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    marginTop: spacing.md,
    alignSelf: "stretch",
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  statLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  statDivider: { width: 1, height: 28, backgroundColor: colors.track },
  sectionHeading: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
    alignSelf: "flex-start",
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  empty: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    overflow: "hidden",
  },
  reviewPhoto: { width: "100%", height: 160, backgroundColor: colors.track },
  reviewBody: { padding: spacing.md, gap: 4 },
  reviewHeader: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  reviewShop: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, flex: 1 },
  reviewRating: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent },
  reviewMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  reviewNote: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
});
