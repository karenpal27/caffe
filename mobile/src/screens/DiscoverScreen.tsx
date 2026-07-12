/**
 * Main feed (prototype home-feed): ranked list from POST /recommendations
 * centered on the session's resolved coordinates. Every card renders the
 * transparency chip. Saves/dismisses post to /interactions.
 */

import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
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
  const { location, clearLocation, signOut } = useSession();
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getRecommendations(location ?? undefined);
      setRecs(res.recommendations);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await signOut();
      else setError("Couldn't load recommendations. Pull to retry.");
    }
  }, [location, signOut]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = (rec: Recommendation) => {
    void api.logInteraction(rec.shop.id, "tap").catch(() => {});
    navigation.navigate("ShopDetail", { recommendation: rec });
  };

  const save = (rec: Recommendation) => {
    setSaved((prev) => new Set(prev).add(rec.shop.id));
    void api.logInteraction(rec.shop.id, "save").catch(() => {});
  };

  const dismiss = (rec: Recommendation) => {
    setDismissed((prev) => new Set(prev).add(rec.shop.id));
    void api.logInteraction(rec.shop.id, "dismiss").catch(() => {});
  };

  const visible = recs?.filter((r) => !dismissed.has(r.shop.id)) ?? null;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerLabel}>Location</Text>
          <Text style={styles.headerValue}>
            {location ? "Near you" : "Occidental College"}
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate("Profile")}
          hitSlop={12}
          style={({ pressed }) => [styles.profileButton, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.profileIcon}>👤</Text>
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
              <Pressable
                onPress={() => navigation.navigate("Profile")}
                style={styles.emptyProfileLink}
              >
                <Text style={styles.emptyProfileText}>Go to profile</Text>
              </Pressable>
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
  profileButton: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  profileIcon: { fontSize: 20 },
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
  emptyProfileLink: { alignItems: "center", padding: spacing.sm },
  emptyProfileText: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
});
