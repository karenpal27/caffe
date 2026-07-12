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
import { api, type CityCollection, type Shop } from "../api/client";
import { placeholderPhoto } from "../components/ShopCard";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList, TabParamList } from "../navigation";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

export function SavedScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "SavedTab">>();
  const stackNav =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Saved">>();
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [passport, setPassport] = useState<CityCollection[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .getSavedShops()
        .then((r) => active && setShops(r.shops))
        .catch(() => active && setShops([]));
      api
        .getCollections()
        .then((r) => active && setPassport(r.collections))
        .catch(() => {});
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
          ListHeaderComponent={
            passport.length > 0 ? (
              <View style={styles.passportBlock}>
                <Text style={styles.passportHeading}>Coffee passport</Text>
                <View style={styles.passportRow}>
                  {passport.map((c) => (
                    <Pressable
                      key={c.city}
                      style={({ pressed }) => [
                        styles.passportCard,
                        pressed && { opacity: 0.85 },
                      ]}
                      onPress={() => stackNav.navigate("CityCollection", { city: c.city })}
                    >
                      <Text style={styles.passportCity}>{c.city}</Text>
                      <Text style={styles.passportStat}>
                        ☕ {c.visited}/{c.total_shops}
                      </Text>
                      <View style={styles.passportTrack}>
                        <View
                          style={[
                            styles.passportFill,
                            {
                              width: `${
                                c.total_shops === 0
                                  ? 0
                                  : Math.round((c.visited / c.total_shops) * 100)
                              }%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.passportSaved}>{c.saved} saved</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.savedHeading}>Saved shops</Text>
              </View>
            ) : null
          }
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
  passportBlock: { marginBottom: spacing.sm },
  passportHeading: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  passportRow: { flexDirection: "row", gap: spacing.md },
  passportCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  passportCity: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  passportStat: { fontFamily: fonts.bold, fontSize: 18, color: colors.accent },
  passportTrack: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.track,
    overflow: "hidden",
  },
  passportFill: {
    height: "100%",
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  passportSaved: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  savedHeading: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
    marginTop: spacing.lg,
  },
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  reviewLink: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
});
