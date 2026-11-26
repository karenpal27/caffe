/**
 * Settings → Shops you didn't like. Shops land here when the user marks
 * "I don't really like this place" or rates a visit under 5/10; listed shops
 * are never recommended. "Show again" takes one off the list.
 */

import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { api, type DislikedShop } from "../api/client";
import { colors, fonts, radii, spacing } from "../theme";

export function DislikedShopsScreen() {
  const [shops, setShops] = useState<DislikedShop[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getDislikes()
        .then((r) => active && setShops(r.dislikes))
        .catch(() => active && setError("Couldn't load your list. Pull back and try again."));
      return () => {
        active = false;
      };
    }, []),
  );

  const showAgain = async (shop: DislikedShop) => {
    setBusyId(shop.shop_id);
    try {
      await api.undislikeShop(shop.shop_id);
      setShops((prev) => (prev ?? []).filter((s) => s.shop_id !== shop.shop_id));
    } catch {
      setError("Couldn't update that shop. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (shops === null && !error) {
    return <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />;
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={shops ?? []}
      keyExtractor={(s) => s.shop_id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListHeaderComponent={
        <Text style={styles.lead}>
          These never show up in your recommendations. A shop lands here when you say you don't really like
          it or rate a visit under 5. Tap "Show again" to let it back in.
        </Text>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>{error ?? "Nothing here. Every shop can still be recommended to you."}</Text>
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <Ionicons name="thumbs-down-outline" size={18} color={colors.textMuted} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {item.shop_name}
            </Text>
            <Text style={styles.meta}>
              {item.source === "low_rating"
                ? `You rated it ${item.my_rating ?? "under 5"}/10`
                : "You said you don't really like it"}
              {item.neighborhood ? ` · ${item.neighborhood}` : ""}
            </Text>
          </View>
          <Pressable
            onPress={() => void showAgain(item)}
            disabled={busyId === item.shop_id}
            hitSlop={8}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{busyId === item.shop_id ? "…" : "Show again"}</Text>
          </Pressable>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.sm },
  lead: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted, lineHeight: 20, marginBottom: spacing.md },
  empty: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted, textAlign: "center", marginTop: spacing.lg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  name: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  button: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  buttonText: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
});
