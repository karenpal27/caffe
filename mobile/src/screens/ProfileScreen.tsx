/**
 * Profile — Beli/Instagram-style: avatar, handle, stats row
 * (reviews / saved / avg rating), then the user's review cards with
 * photos, then account actions.
 */

import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { FlatList, Image, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, photoUri, type MyReview } from "../api/client";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";

export function ProfileScreen() {
  const { signOut, clearLocation } = useSession();
  const [reviews, setReviews] = useState<MyReview[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [email, setEmail] = useState<string | null>(null);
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
          setEmail(me.email);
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

  const handle = email ? `@${email.split("@")[0]}` : "";
  const initial = (email?.[0] ?? "c").toUpperCase();
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : "—";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <FlatList
        data={reviews}
        keyExtractor={(r) => r.shop_id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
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
          <View style={styles.reviewCard}>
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
              {item.order_text && (
                <Text style={styles.reviewMeta}>Ordered: {item.order_text}</Text>
              )}
              {item.note && <Text style={styles.reviewNote}>{item.note}</Text>}
            </View>
          </View>
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            <PrimaryButton title="Change my area" onPress={clearLocation} />
            <PrimaryButton title="Log out" onPress={() => void signOut()} />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  headerBlock: { alignItems: "center", paddingTop: spacing.lg, gap: spacing.xs },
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
  footer: { gap: spacing.sm, marginTop: spacing.lg },
});
