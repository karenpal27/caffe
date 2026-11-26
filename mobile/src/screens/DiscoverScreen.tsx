/**
 * Main feed (prototype home-feed): ranked list from POST /recommendations
 * centered on the session's resolved coordinates. Every card renders the
 * transparency chip. Saves/dismisses post to /interactions.
 *
 * Removing a shop (✕) or clearing "Recommend me" shows an Undo bar for a few
 * seconds. A dismiss is only sent to the server once that window closes, so
 * an undone dismiss never reaches the recommender or the user-testing counts.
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
import { api, ApiError, type OneTimeAnswers, type Recommendation, type Shop } from "../api/client";
import { AreaPickerSheet } from "../components/AreaPickerSheet";
import { FeedRatingBar } from "../components/FeedRatingBar";
import { RecommendMeSheet } from "../components/RecommendMeSheet";
import { ShopCard } from "../components/ShopCard";
import { ShopPhoto } from "../components/ShopPhoto";
import { PrimaryButton } from "../components/ui";
import { TEST_ARMS, useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

/** How long the Undo bar stays up before a removal is final. */
const UNDO_WINDOW_MS = 5000;

/** The feed shows this many at a time; "Show more" adds the next batch. */
const PAGE_SIZE = 10;

/** Filter chips shown before "More" (about two rows on a phone). */
const COLLAPSED_FILTERS = 6;

/**
 * Filter chips (user-testing request). A shop passes a chip if it has any of
 * the chip's tags; several chips must all pass. Tags come from the catalog,
 * so nothing here is guessed about a shop.
 */
const FILTER_TAGS: { key: string; label: string; attrs: string[] }[] = [
  { key: "quiet", label: "Quiet", attrs: ["noise_quiet"] },
  { key: "wifi", label: "Wifi", attrs: ["wifi"] },
  { key: "study", label: "Good for studying", attrs: ["work_friendly"] },
  { key: "outdoor", label: "Outdoor seating", attrs: ["outdoor_seating", "patio"] },
  { key: "spacious", label: "Roomy", attrs: ["spacious"] },
  { key: "cozy", label: "Cozy", attrs: ["cozy"] },
  { key: "food", label: "Food", attrs: ["food", "full_menu"] },
  { key: "pastries", label: "Pastries", attrs: ["pastries", "bakery"] },
  { key: "matcha", label: "Matcha", attrs: ["matcha"] },
  { key: "tea", label: "Tea", attrs: ["tea"] },
  { key: "pour_over", label: "Pour-over", attrs: ["pour_over"] },
  { key: "roaster", label: "Roasts in-house", attrs: ["roaster"] },
  { key: "late", label: "Open late", attrs: ["open_late"] },
  { key: "parking", label: "Parking lot", attrs: ["parking_lot"] },
  { key: "grab", label: "Grab & go", attrs: ["grab_and_go"] },
];

export function DiscoverScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Discover">>();
  const { location, locationLabel, setLocation, signOut, testVariant, setTestVariant } =
    useSession();
  const testArm = TEST_ARMS.find((a) => a.variant === testVariant) ?? null;
  // "Recommend me" is part of test A only: CosRA (B) and TECosRA (C) rank by
  // visit history and barely react to one-time answers, so it's hidden there.
  const recommendMeAvailable = !testArm || testArm.variant === "baseline";
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  // Back to the top 10 whenever the feed, search or filters change.
  useEffect(() => setShown(PAGE_SIZE), [recs, search, filters]);
  const toggleFilter = (key: string) =>
    setFilters((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  // Whole catalog, fetched the first time someone searches, so search can
  // find shops that aren't in this feed (dismissed, out of range, etc.).
  const [catalog, setCatalog] = useState<Shop[] | null>(null);
  useEffect(() => {
    if (search.length === 0 || catalog !== null) return;
    api
      .listShops()
      .then((r) => setCatalog(r.shops))
      .catch(() => setCatalog([]));
  }, [search, catalog]);
  // Which algorithm variant served this feed — echoed on every interaction
  // so save/tap rates can be compared per variant.
  const [variant, setVariant] = useState<string | undefined>(undefined);
  // "Recommend me": answers for this trip only (null = the normal feed).
  const [oneTime, setOneTime] = useState<OneTimeAnswers | null>(null);
  const [recommendMeOpen, setRecommendMeOpen] = useState(false);
  const [areaOpen, setAreaOpen] = useState(false);
  // Bumps on every loaded feed so the satisfaction question resets.
  const [feedKey, setFeedKey] = useState(0);

  // Undo bar: one pending action at a time. onExpire runs when the window
  // closes (or a new action replaces it, or the screen goes away).
  const [undoMessage, setUndoMessage] = useState<string | null>(null);
  // Optional second button on the bar (e.g. "Don't like it" after removing a shop).
  const [undoExtra, setUndoExtra] = useState<{ label: string; run: () => void } | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const undoRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    onUndo: () => void;
    onExpire?: () => void;
  } | null>(null);

  const finishUndo = useCallback((undo: boolean) => {
    const u = undoRef.current;
    if (!u) return;
    clearTimeout(u.timer);
    undoRef.current = null;
    setUndoMessage(null);
    setUndoExtra(null);
    setCanUndo(false);
    if (undo) u.onUndo();
    else u.onExpire?.();
  }, []);

  const showUndo = (
    message: string,
    onUndo: () => void,
    onExpire?: () => void,
    extra?: { label: string; run: () => void },
  ) => {
    finishUndo(false);
    const timer = setTimeout(() => finishUndo(false), UNDO_WINDOW_MS);
    undoRef.current = { timer, onUndo, onExpire };
    setUndoMessage(message);
    setUndoExtra(extra ?? null);
    setCanUndo(true);
  };

  /** The bar's second button: runs once; the bar then just confirms (no Undo) and closes. */
  const runUndoExtra = () => {
    const extra = undoExtra;
    const u = undoRef.current;
    if (!extra || !u) return;
    setUndoExtra(null);
    setCanUndo(false);
    extra.run();
    clearTimeout(u.timer);
    undoRef.current = { ...u, timer: setTimeout(() => finishUndo(false), 2500) };
  };

  // Leaving the screen commits whatever is still pending.
  useEffect(() => () => finishUndo(false), [finishUndo]);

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

  // Switching to B or C drops any trip answers from test A.
  useEffect(() => {
    if (!recommendMeAvailable) setOneTime(null);
  }, [recommendMeAvailable]);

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
    const shopId = rec.shop.id;
    // Captured now, so a later algorithm switch can't mislabel this dismiss.
    const servedBy = variant;
    const trip = oneTime ?? undefined;
    setDismissed((prev) => new Set(prev).add(shopId));
    showUndo(
      `Removed ${rec.shop.name}`,
      () =>
        setDismissed((prev) => {
          const next = new Set(prev);
          next.delete(shopId);
          return next;
        }),
      () => void api.logInteraction(shopId, "dismiss", servedBy, trip).catch(() => {}),
      {
        label: "Don't like it",
        // Also "I don't really like this place": never recommended again (Settings can undo).
        run: () => {
          void api.dislikeShop(shopId).catch(() => {});
          setUndoMessage(`Won't show ${rec.shop.name} again`);
        },
      },
    );
  };

  const clearTrip = () => {
    const previous = oneTime;
    if (!previous) return;
    setRecs(null);
    setOneTime(null);
    showUndo("Back to your usual feed", () => {
      setRecs(null);
      setOneTime(previous);
    });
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

  const activeFilters = FILTER_TAGS.filter((f) => filters.includes(f.key));
  const matchesFilters = (attrs: string[]) =>
    activeFilters.every((f) => f.attrs.some((a) => attrs.includes(a)));

  // Everything that passes search + filters, in ranked order…
  const matching =
    recs
      ?.filter((r) => !dismissed.has(r.shop.id))
      .filter(
        (r) =>
          search.trim().length === 0 ||
          r.shop.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
      .filter((r) => matchesFilters(r.shop.attrs ?? [])) ?? (error ? [] : null); // on error, show the message + retry instead of spinning forever
  // …of which the first 10 show, then 10 more per "Show more".
  const visible = matching ? matching.slice(0, shown) : null;
  const hiddenCount = matching ? Math.max(0, matching.length - shown) : 0;

  // Search matches that aren't in the feed above (never re-ranked, just listed).
  const query = search.trim().toLowerCase();
  const otherMatches =
    query.length === 0 || catalog === null
      ? []
      : catalog
          .filter((s) => s.name.toLowerCase().includes(query))
          .filter((s) => !(matching ?? []).some((r) => r.shop.id === s.id))
          .slice(0, 8);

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
        {recommendMeAvailable && (
          <Pressable
            onPress={() => setRecommendMeOpen(true)}
            style={({ pressed }) => [styles.recommendMe, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="sparkles" size={14} color="#ffffff" />
            <Text style={styles.recommendMeLabel} numberOfLines={1}>
              Recommend me
            </Text>
          </Pressable>
        )}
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

      {/* Filters wrap inside the same margins as the cards (no sideways scrolling).
          Collapsed: the first few plus any picked; "More" shows the rest. */}
      <View style={styles.filterWrap}>
        {FILTER_TAGS.filter((f, i) => filtersOpen || i < COLLAPSED_FILTERS || filters.includes(f.key)).map((f) => {
          const on = filters.includes(f.key);
          return (
            <Pressable
              key={f.key}
              onPress={() => toggleFilter(f.key)}
              style={[styles.filterChip, on && styles.filterChipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.filterLabel, on && styles.filterLabelOn]} numberOfLines={1}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setFiltersOpen((o) => !o)}
          style={[styles.filterChip, styles.filterMore]}
          hitSlop={4}
        >
          <Text style={[styles.filterLabel, { color: colors.accent }]}>
            {filtersOpen ? "Fewer" : `More (${FILTER_TAGS.length - COLLAPSED_FILTERS})`}
          </Text>
          <Ionicons name={filtersOpen ? "chevron-up" : "chevron-down"} size={14} color={colors.accent} />
        </Pressable>
        {filters.length > 0 && (
          <Pressable onPress={() => setFilters([])} style={[styles.filterChip, styles.filterMore]} hitSlop={4}>
            <Ionicons name="close" size={14} color={colors.accent} />
            <Text style={[styles.filterLabel, { color: colors.accent }]}>Clear</Text>
          </Pressable>
        )}
      </View>
      {activeFilters.length > 0 && matching && (
        <Text style={styles.filterCount}>
          {matching.length === 1 ? "1 shop has" : `${matching.length} shops have`}{" "}
          {activeFilters.map((f) => f.label.toLowerCase()).join(" + ")}
        </Text>
      )}

      {recommendMeAvailable && oneTimeSummary && (
        <View style={styles.oneTimeBanner}>
          <Pressable style={{ flex: 1 }} onPress={() => setRecommendMeOpen(true)}>
            <Text style={styles.oneTimeTitle}>Picks for this trip</Text>
            <Text style={styles.oneTimeDetail}>{oneTimeSummary}</Text>
          </Pressable>
          <Pressable onPress={clearTrip} hitSlop={10} style={styles.oneTimeClear}>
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
          ListFooterComponent={
            <>
            {hiddenCount > 0 && (
              <Pressable
                onPress={() => setShown((n) => n + PAGE_SIZE)}
                style={({ pressed }) => [styles.showMore, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.showMoreLabel}>
                  Show more ({Math.min(PAGE_SIZE, hiddenCount)} of {hiddenCount} left)
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.accent} />
              </Pressable>
            )}
            {otherMatches.length > 0 ? (
              <View style={styles.otherBlock}>
                <Text style={styles.otherTitle}>Other shops</Text>
                <Text style={styles.otherHint}>Not in your recommendations right now.</Text>
                {otherMatches.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => navigation.navigate("Review", { shop: s })}
                    style={({ pressed }) => [styles.otherRow, pressed && { opacity: 0.8 }]}
                  >
                    <ShopPhoto name={s.name} style={styles.otherThumb} compact />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.otherName} numberOfLines={1}>
                        {s.name}
                      </Text>
                      <Text style={styles.otherMeta}>
                        ★ {Number(s.rating).toFixed(1)} ({s.rating_count}) · {s.price}
                      </Text>
                    </View>
                    <Text style={styles.otherAction}>review ›</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            </>
          }
          ListEmptyComponent={
            activeFilters.length > 0 && !error && query.length === 0 ? (
              <View style={styles.emptyBlock}>
                <Text style={styles.empty}>
                  None of your recommendations have all of those. Try removing a filter.
                </Text>
                <PrimaryButton title="Clear filters" onPress={() => setFilters([])} />
              </View>
            ) : query.length > 0 && !error ? (
              otherMatches.length > 0 || catalog === null ? null : (
                <Text style={styles.empty}>No shops match “{search.trim()}”.</Text>
              )
            ) : (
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
            )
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

      {undoMessage && (
        <View
          style={[
            styles.undoBar,
            { bottom: testArm && visible !== null && visible.length > 0 && variant ? 200 : spacing.lg },
          ]}
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.undoText} numberOfLines={1}>
            {undoMessage}
          </Text>
          {undoExtra && (
            <Pressable onPress={runUndoExtra} hitSlop={10}>
              <Text style={styles.undoExtra}>{undoExtra.label}</Text>
            </Pressable>
          )}
          {canUndo && (
            <Pressable onPress={() => finishUndo(true)} hitSlop={10}>
              <Text style={styles.undoAction}>Undo</Text>
            </Pressable>
          )}
        </View>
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
  undoBar: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.text,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 2,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
  undoText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: "#ffffff" },
  undoAction: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accentSoft },
  undoExtra: { fontFamily: fonts.medium, fontSize: 14, color: "#ffffff", textDecorationLine: "underline" },
  filterWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md - 4,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.track,
  },
  filterChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  filterMore: { borderColor: colors.accentSoft, backgroundColor: "transparent" },
  filterLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary },
  filterLabelOn: { color: "#ffffff" },
  filterCount: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  showMore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.md,
    paddingVertical: spacing.md - 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.accentSoft,
    backgroundColor: colors.surface,
  },
  showMoreLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  emptyBlock: { marginTop: spacing.xl, gap: spacing.md },
  emptyTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
    textAlign: "center",
  },
  otherBlock: { marginTop: spacing.lg, gap: spacing.sm },
  otherTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  otherHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  otherRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  otherThumb: { width: 44, height: 44, borderRadius: radii.sm },
  otherName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  otherMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  otherAction: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
});
