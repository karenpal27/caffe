/**
 * Main feed (prototype home-feed): ranked list from POST /recommendations
 * centered on the session's resolved coordinates. Every card renders the
 * transparency chip. Saves/dismisses post to /interactions.
 */

import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { api, ApiError, type OneTimeAnswers, type Recommendation } from "../api/client";
import { AreaPickerSheet } from "../components/AreaPickerSheet";
import { FeedRatingBar } from "../components/FeedRatingBar";
import { RecommendMeSheet } from "../components/RecommendMeSheet";
import { ShopCard } from "../components/ShopCard";
import { PrimaryButton } from "../components/ui";
import { TEST_ARMS, useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

export function DiscoverScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Discover">>();
  const { location, locationLabel, setLocation, signOut, testVariant, setTestVariant } =
    useSession();
  const testArm = TEST_ARMS.find((a) => a.variant === testVariant) ?? null;
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Which algorithm variant served this feed — echoed on every interaction
  // so save/tap rates can be compared per variant.
  const [variant, setVariant] = useState<string | undefined>(undefined);
  // "Recommend me": answers for this trip only (null = the normal feed).
  const [oneTime, setOneTime] = useState<OneTimeAnswers | null>(null);
  const [recommendMeOpen, setRecommendMeOpen] = useState(false);
  const [areaOpen, setAreaOpen] = useState(false);
  // Bumps on every loaded feed so the satisfaction question resets.
  const [feedKey, setFeedKey] = useState(0);

  // Only the newest request may update the feed (fast area switches can
  // otherwise let an older, slower response overwrite the new area).
  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setError(null);
    try {
      const res = await api.getRecommendations(location ?? undefined, {
        variant: testVariant ?? undefined,
        oneTime: oneTime ?? undefined,
      });
      if (seq !== requestSeq.current) return;
      setRecs(res.recommendations);
      setVariant(res.variant);
      setFeedKey((k) => k + 1);
    } catch (e) {
      if (seq !== requestSeq.current) return;
      if (e instanceof ApiError && e.status === 401) await signOut();
      else setError("Couldn't load recommendations. Pull to retry.");
    }
  }, [location, signOut, testVariant, oneTime]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = (rec: Recommendation) => {
    void api.logInteraction(rec.shop.id, "tap", variant, oneTime ?? undefined).catch(() => {});
    navigation.navigate("ShopDetail", { recommendation: rec });
  };

  const save = (rec: Recommendation) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSaved((prev) => new Set(prev).add(rec.shop.id));
    void api.logInteraction(rec.shop.id, "save", variant, oneTime ?? undefined).catch(() => {});
  };

  const dismiss = (rec: Recommendation) => {
    setDismissed((prev) => new Set(prev).add(rec.shop.id));
    void api.logInteraction(rec.shop.id, "dismiss", variant, oneTime ?? undefined).catch(() => {});
  };

  /** Facilitator shortcut: long-press the test tag to move to the next algorithm. */
  const cycleTestArm = () => {
    if (!testArm) return;
    const i = TEST_ARMS.findIndex((a) => a.variant === testArm.variant);
    setTestVariant(TEST_ARMS[(i + 1) % TEST_ARMS.length]!.variant);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const oneTimeSummary = oneTime
    ? [
        { focus_work: "Study/Work", social: "Chill", quick_grab: "Grab&Go" }[oneTime.primaryUse ?? "focus_work"],
        oneTime.maxDistanceMi !== undefined ? `≤ ${oneTime.maxDistanceMi} mi` : null,
        oneTime.noisePref && oneTime.noisePref !== "any"
          ? { quiet: "Quiet", some_buzz: "Some buzz", lively: "Lively" }[oneTime.noisePref]
          : null,
        oneTime.workNeed && oneTime.workNeed !== "none" ? "Wifi" : null,
        oneTime.driving ? "Parking" : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  const visible =
    recs
      ?.filter((r) => !dismissed.has(r.shop.id))
      .filter(
        (r) =>
          search.length === 0 ||
          r.shop.name.toLowerCase().includes(search.toLowerCase()),
      ) ?? null;

  const rateFeed = async (rating: number, comment: string) => {
    if (!variant) throw new Error("no feed");
    await api.rateFeed({
      variant,
      rating,
      ...(comment ? { comment } : {}),
      shopIds: (visible ?? []).slice(0, 10).map((r) => r.shop.id),
      ...(oneTime ? { oneTime } : {}),
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {/* Location header + dark search bar, per home-feed.png */}
      <View style={styles.header}>
        {/* Location shrinks (one line, …) so the right-hand button always fits. */}
        <View style={styles.headerLeft}>
          <View style={styles.headerLabelRow}>
            <Text style={styles.headerLabel}>Location</Text>
            {testArm && (
              <Pressable onLongPress={cycleTestArm} delayLongPress={600} hitSlop={8}>
                <Text style={styles.testTag}>Test {testArm.label}</Text>
              </Pressable>
            )}
          </View>
          <Pressable onPress={() => setAreaOpen(true)} hitSlop={8}>
            <Text style={styles.headerValue} numberOfLines={1}>
              {locationLabel ?? (location ? "Near you" : "Occidental College")}{" "}
              <Text style={styles.headerChevron}>⌄</Text>
            </Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => setRecommendMeOpen(true)}
          style={({ pressed }) => [styles.recommendMe, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="sparkles" size={14} color="#ffffff" />
          <Text style={styles.recommendMeLabel} numberOfLines={1}>
            Recommend me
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
          onPress={() => navigation.navigate("Map")}
          style={({ pressed }) => [styles.mapButton, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="map-outline" size={20} color="#ffffff" />
        </Pressable>
      </View>

      {oneTimeSummary && (
        <View style={styles.oneTimeBanner}>
          <Pressable style={{ flex: 1 }} onPress={() => setRecommendMeOpen(true)}>
            <Text style={styles.oneTimeTitle}>Picks for this trip</Text>
            <Text style={styles.oneTimeDetail}>{oneTimeSummary}</Text>
          </Pressable>
          <Pressable onPress={() => setOneTime(null)} hitSlop={10} style={styles.oneTimeClear}>
            <Text style={styles.oneTimeClearLabel}>Back to my feed</Text>
            <Ionicons name="close" size={14} color={colors.accent} />
          </Pressable>
        </View>
      )}

      {visible === null ? (
        <ActivityIndicator color={colors.accent} style={styles.loader} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r) => r.shop.id}
          contentContainerStyle={[styles.list, testArm ? { paddingBottom: 190 } : null]}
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
              <PrimaryButton title="Change area" onPress={() => setAreaOpen(true)} />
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

      {testArm && visible !== null && visible.length > 0 && variant && (
        <FeedRatingBar feedKey={feedKey} armLabel={testArm.label} onSubmit={rateFeed} />
      )}

      <AreaPickerSheet
        visible={areaOpen}
        currentLabel={locationLabel}
        onClose={() => setAreaOpen(false)}
        onPick={(coords, label) => {
          setAreaOpen(false);
          if (label === locationLabel && coords.lat === location?.lat && coords.lng === location?.lng) return;
          setRecs(null); // show the spinner, not the old area's shops
          setLocation(coords, label);
        }}
      />

      <RecommendMeSheet
        visible={recommendMeOpen}
        initial={oneTime}
        onClose={() => setRecommendMeOpen(false)}
        onSubmit={(answers) => {
          setRecommendMeOpen(false);
          setRecs(null);
          setOneTime(answers);
        }}
      />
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
  headerLeft: { flex: 1, minWidth: 0, marginRight: spacing.sm },
  headerLabelRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  testTag: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.accentPressed,
    backgroundColor: colors.panel,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  recommendMe: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md - 4,
    paddingVertical: spacing.sm,
  },
  recommendMeLabel: { fontFamily: fonts.semibold, fontSize: 13, color: "#ffffff" },
  oneTimeBanner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "#fdf4ee",
    borderWidth: 1,
    borderColor: colors.accentSoft,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  oneTimeTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  oneTimeDetail: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  oneTimeClear: { flexDirection: "row", alignItems: "center", gap: 4 },
  oneTimeClearLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.accent },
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
