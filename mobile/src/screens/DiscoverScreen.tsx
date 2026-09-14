/**
 * Main feed (prototype home-feed): ranked list from POST /recommendations
 * centered on the session's resolved coordinates. Every card renders the
 * transparency chip. Saves/dismisses post to /interactions.
 */

import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError, type Recommendation } from "../api/client";
import { ShopCard } from "../components/ShopCard";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

export function DiscoverScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Discover">>();
  const { location, locationLabel, clearLocation, signOut, requireOnboarding } = useSession();
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Which algorithm variant served this feed — echoed on every interaction
  // so save/tap rates can be compared per variant.
  const [variant, setVariant] = useState<string | undefined>(undefined);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getRecommendations(location ?? undefined);
      setRecs(res.recommendations);
      setVariant(res.variant);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await signOut();
      // Token valid but no preferences yet (e.g. a guest who hasn't finished
      // onboarding) — send them to the quiz instead of a dead error.
      else if (e instanceof ApiError && e.status === 409) requireOnboarding();
      else setError("Couldn't load recommendations. Pull to retry.");
    }
  }, [location, signOut, requireOnboarding]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = (rec: Recommendation) => {
    void api.logInteraction(rec.shop.id, "tap", variant).catch(() => {});
    navigation.navigate("ShopDetail", { recommendation: rec });
  };

  const save = (rec: Recommendation) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSaved((prev) => new Set(prev).add(rec.shop.id));
    void api.logInteraction(rec.shop.id, "save", variant).catch(() => {});
  };

  const dismiss = (rec: Recommendation) => {
    setDismissed((prev) => new Set(prev).add(rec.shop.id));
    void api.logInteraction(rec.shop.id, "dismiss", variant).catch(() => {});
  };

  const visible =
    recs
      ?.filter((r) => !dismissed.has(r.shop.id))
      .filter(
        (r) =>
          search.length === 0 ||
          r.shop.name.toLowerCase().includes(search.toLowerCase()),
      ) ?? null;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {/* Location header + dark search bar, per home-feed.png */}
      <View style={styles.header}>
        <Pressable onPress={clearLocation} hitSlop={8}>
          <Text style={styles.headerLabel}>Location</Text>
          <Text style={styles.headerValue}>
            {locationLabel ?? (location ? "Near you" : "Occidental College")}{" "}
            <Text style={styles.headerChevron}>⌄</Text>
          </Text>
        </Pressable>
      </View>
      <View style={styles.searchRow}>
        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search coffee"
            placeholderTextColor="#a2a2a2"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <Pressable
          onPress={() => navigation.navigate("Neighborhoods")}
          style={({ pressed }) => [styles.mapButton, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="list-outline" size={20} color="#ffffff" />
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate("Map")}
          style={({ pressed }) => [styles.mapButton, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="map-outline" size={20} color="#ffffff" />
        </Pressable>
      </View>

      {visible === null ? (
        <ActivityIndicator color={colors.accent} style={styles.loader} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r) => r.shop.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
          }
          ListEmptyComponent={
            <View style={styles.emptyBlock}>
              <Text style={styles.emptyTitle}>
                {error ? "Something went wrong" : "No coffee shops near you (yet)"}
              </Text>
              <Text style={styles.empty}>
                {error ??
                  "Caffe doesn't know any shops within your radius of this spot. Try a different area, or check back as we add more cities."}
              </Text>
              <PrimaryButton title="Change area" onPress={clearLocation} />
            </View>
          }
          renderItem={({ item }) => (
            <ShopCard
              recommendation={item}
              onPress={() => open(item)}
              onSave={() => save(item)}
              onDismiss={() => dismiss(item)}
              saved={saved.has(item.shop.id)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint },
  headerValue: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  headerChevron: { color: colors.accent },
  searchRow: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
  },
  searchBar: {
    // Dark search pill from the prototype home feed.
    flex: 1,
    backgroundColor: colors.text,
    borderRadius: radii.md,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  mapButton: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  searchIcon: { fontSize: 18, color: "#a2a2a2" },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.md - 4,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: "#ffffff",
  },
  loader: { marginTop: spacing.xl },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  emptyBlock: { marginTop: spacing.xl, gap: spacing.md },
  emptyTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
    textAlign: "center",
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
});
