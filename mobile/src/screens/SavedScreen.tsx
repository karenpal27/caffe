/**
 * Saved shops — everything the user has ♥-saved (bookmark tab in the
 * prototype's bottom bar). Server filters out shops dismissed after saving.
 */

import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, type Shop } from "../api/client";
import { placeholderPhoto } from "../components/ShopCard";
import { colors, fonts, radii, spacing } from "../theme";
import type { TabParamList } from "../navigation";

export function SavedScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "SavedTab">>();
  const [shops, setShops] = useState<Shop[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getSavedShops()
        .then((r) => active && setShops(r.shops))
        .catch(() => active && setShops([]));
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <Text style={styles.title}>Saved</Text>
      {shops === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={shops}
          keyExtractor={(s) => s.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          ListEmptyComponent={
            <Text style={styles.empty}>
              Nothing saved yet — tap the ♡ on any shop in your feed.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() =>
                navigation.navigate("HomeTab", { screen: "Review", params: { shop: item } })
              }
            >
              {/* Album-art style thumbnail, Spotify-row layout */}
              <Image source={{ uri: placeholderPhoto(item.id) }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  ★ {Number(item.rating).toFixed(1)} ({item.rating_count}) · {item.price}
                </Text>
              </View>
              <Text style={styles.reviewLink}>rate ›</Text>
            </Pressable>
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
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.md,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radii.sm,
    backgroundColor: colors.track,
  },
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  reviewLink: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
});
