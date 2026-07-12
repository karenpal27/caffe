import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, type MyReview } from "../api/client";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";

export function ProfileScreen() {
  const { signOut, clearLocation } = useSession();
  const [reviews, setReviews] = useState<MyReview[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getMyReviews()
        .then((r) => active && setReviews(r.reviews))
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <Text style={styles.title}>Profile</Text>
      <FlatList
        data={reviews}
        keyExtractor={(r) => r.shop_id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={
          <Text style={styles.sectionHeading}>
            My reviews {reviews.length > 0 ? `(${reviews.length})` : ""}
          </Text>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            No reviews yet — rate a shop from the + tab or your saved list.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <Text style={styles.reviewShop} numberOfLines={1}>
                {item.shop_name}
              </Text>
              <Text style={styles.reviewRating}>☕ {item.rating}/10</Text>
            </View>
            {item.order_text && <Text style={styles.reviewMeta}>Ordered: {item.order_text}</Text>}
            {item.note && <Text style={styles.reviewNote}>{item.note}</Text>}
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
  title: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  sectionHeading: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  empty: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  reviewHeader: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  reviewShop: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, flex: 1 },
  reviewRating: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent },
  reviewMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  reviewNote: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  footer: { gap: spacing.sm, marginTop: spacing.lg },
});
