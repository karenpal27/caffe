/**
 * Community feed (the chat-bubble tab in the prototype's bottom bar):
 * recent reviews from all Caffe users, photo-forward like the home feed.
 * Reviewer identities are masked server-side (emails are PII).
 */

import { ReviewExtras } from "../components/ReviewExtras";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, photoUri, type FeedReview } from "../api/client";
import { colors, fonts, radii, spacing } from "../theme";

function timeAgo(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/**
 * Sample reviews have no real photos. About half of them show a labeled
 * placeholder instead, so participants see what a review with a photo
 * looks like. Picked by a stable hash so the same reviews always get one.
 */
function samplePhotoPlaceholder(r: FeedReview): boolean {
  if (!r.is_sample || r.photo_url) return false;
  let h = 0;
  for (const ch of r.shop_id + r.reviewer) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (h >>> 0) % 2 === 0;
}

export function FeedScreen() {
  const [reviews, setReviews] = useState<FeedReview[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getRecentReviews()
        .then((r) => active && setReviews(r.reviews))
        .catch(() => active && setReviews([]));
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <Text style={styles.title}>What people are sipping</Text>
      {reviews === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={reviews}
          keyExtractor={(r, i) => `${r.shop_id}-${r.reviewer}-${i}`}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          ListEmptyComponent={
            <Text style={styles.empty}>No reviews yet — be the first from the + tab.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{item.reviewer.slice(0, 2)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewer}>
                    @{item.reviewer} <Text style={styles.headerMuted}>rated</Text>{" "}
                    {item.shop_name}
                  </Text>
                  <View style={styles.timeRow}>
                    <Text style={styles.time}>{timeAgo(item.updated_at)}</Text>
                    {item.is_sample && (
                      <View style={styles.samplePill}>
                        <Text style={styles.sampleText}>Sample</Text>
                      </View>
                    )}
                  </View>
                </View>
                <Text style={styles.rating}>☕ {item.rating}/10</Text>
              </View>
              {item.photo_url && (
                <Image source={{ uri: photoUri(item.photo_url) }} style={styles.photo} />
              )}
              {samplePhotoPlaceholder(item) && (
                <View
                  style={[styles.photo, styles.photoPlaceholder]}
                  accessibilityLabel="Photo attached (sample placeholder)"
                >
                  <Ionicons name="image-outline" size={30} color={colors.textMuted} />
                  <Text style={styles.photoPlaceholderTitle}>Photo attached</Text>
                  <Text style={styles.photoPlaceholderNote}>Sample review placeholder</Text>
                </View>
              )}
              <ReviewExtras items={item.items} orderText={item.order_text} amenities={item.amenities} />
              {item.note && <Text style={styles.note}>{item.note}</Text>}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: fonts.semibold, fontSize: 13, color: "#ffffff" },
  reviewer: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  headerMuted: { fontFamily: fonts.regular, color: colors.textMuted },
  time: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint },
  timeRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  samplePill: {
    backgroundColor: colors.panel,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  sampleText: { fontFamily: fonts.medium, fontSize: 10, color: colors.textSecondary },
  rating: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent },
  photo: { width: "100%", height: 180, borderRadius: radii.sm, backgroundColor: colors.track },
  photoPlaceholder: {
    backgroundColor: colors.panel,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  photoPlaceholderTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textSecondary },
  photoPlaceholderNote: { fontFamily: fonts.regular, fontSize: 11, color: colors.textFaint },
  order: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
});
