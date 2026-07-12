/**
 * One passport page: every Caffe shop in a city with the user's own
 * status — ✓ visited (reviewed, with their ☕ rating), ♥ saved, or
 * still-to-try. Tap a shop to review it.
 */

import { useRoute, useNavigation, type RouteProp } from "@react-navigation/native";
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
import { api, type CityShop } from "../api/client";
import { placeholderPhoto } from "../components/ShopCard";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList, TabParamList } from "../navigation";

type CityRoute = RouteProp<RootStackParamList, "CityCollection">;

export function CityCollectionScreen() {
  const route = useRoute<CityRoute>();
  const navigation = useNavigation();
  const { city } = route.params;
  const [shops, setShops] = useState<CityShop[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getCityShops(city)
        .then((r) => active && setShops(r.shops))
        .catch(() => active && setShops([]));
      return () => {
        active = false;
      };
    }, [city]),
  );

  const visited = shops?.filter((s) => s.my_rating !== null).length ?? 0;

  const openReview = (shop: CityShop) => {
    (navigation.getParent() as BottomTabNavigationProp<TabParamList> | undefined)?.navigate(
      "HomeTab",
      { screen: "Review", params: { shop } },
    );
  };

  return (
    <View style={styles.screen}>
      {shops === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={shops}
          keyExtractor={(s) => s.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListHeaderComponent={
            <Text style={styles.progress}>
              ☕ {visited}/{shops.length} visited
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
              onPress={() => openReview(item)}
            >
              <Image source={{ uri: placeholderPhoto(item.id) }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.meta}>
                  ★ {Number(item.rating).toFixed(1)} · {item.price}
                  {item.saved ? "  ♥ saved" : ""}
                </Text>
              </View>
              {item.my_rating !== null ? (
                <View style={styles.stamp}>
                  <Text style={styles.stampText}>☕ {item.my_rating}/10</Text>
                </View>
              ) : (
                <Text style={styles.toTry}>to try</Text>
              )}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg },
  progress: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.text,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.md,
  },
  thumb: { width: 48, height: 48, borderRadius: radii.sm, backgroundColor: colors.track },
  name: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  stamp: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  stampText: { fontFamily: fonts.semibold, fontSize: 12, color: "#ffffff" },
  toTry: { fontFamily: fonts.medium, fontSize: 12, color: colors.textFaint },
});
