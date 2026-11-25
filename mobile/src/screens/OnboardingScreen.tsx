/**
 * Preference quiz — the cold-start input (AGENTS.md §5.1), onboarding v2.
 * Every question maps to something the shop catalog actually records, so each
 * answer can move the ranking. Dropped in v2 (no matching shop data): roast,
 * syrup, milk, hot/iced and strength. Cold brew folds into espresso.
 * Styled after the prototype screens (design-reference: coffee-prefs.png,
 * shop-prefs.png — toggle track, section headings, #c67c4e submit bar).
 */

import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ALL_DRINKS, api, type DrinkChoice, type PreferencesInput, type RankableFactor } from "../api/client";
import { ChipRow, PrimaryButton, SegmentedToggle } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, spacing } from "../theme";

type Dietary = PreferencesInput["dietary"][number];
type Brew = PreferencesInput["brewPref"];
type Noise = NonNullable<PreferencesInput["noisePref"]>;
type WorkNeed = NonNullable<PreferencesInput["workNeed"]>;
type Transport = NonNullable<PreferencesInput["transport"]>;
type Food = NonNullable<PreferencesInput["foodPref"]>;
type Sweetness = NonNullable<PreferencesInput["sweetness"]>;
type Parking = NonNullable<PreferencesInput["parkingNeed"]>;
type Seating = NonNullable<PreferencesInput["seatingPref"]>;

/** Plain-language meaning of each answer, shown under the choice. */
const SWEETNESS_HINT: Record<Sweetness, string> = {
  not_sweet: "Black, or just milk — no syrup or sugar.",
  a_little: "A splash of syrup, honey or sugar.",
  sweet: "Flavored lattes and sweet signature drinks.",
};
const PRICE_HINT: Record<PreferencesInput["priceTolerance"], string> = {
  $: "Budget-friendly — simple drip coffee and basic lattes.",
  $$: "Typical café prices.",
  $$$: "Happy to pay more for specialty or signature drinks.",
};

const STEPS = ["Your drinks", "Your spot", "Getting there", "What matters most"] as const;

/** Rankable factors, in the order shown before the user moves anything. */
const FACTOR_LABELS: Record<RankableFactor, string> = {
  drink: "What I drink",
  purpose: "Why I'm going (study, hang out, grab & go)",
  noise: "Noise level",
  work: "Wifi & outlets",
  food: "Food",
  sweetness: "Sweetness",
  price: "Price",
  distance: "Distance",
  parking: "Parking",
  seating: "Seating (inside or outside)",
};
const DEFAULT_ORDER: RankableFactor[] = ["drink", "purpose", "noise", "work", "distance", "price", "food", "seating", "sweetness", "parking"];

const DRINK_OPTIONS: { value: DrinkChoice; label: string }[] = [
  { value: "espresso", label: "Espresso" },
  { value: "pour_over_filter", label: "Pour-over" },
  { value: "milk_based", label: "Milk drinks" },
  { value: "matcha", label: "Matcha" },
  { value: "tea", label: "Tea" },
  { value: "non_caffeinated", label: "Non-caffeinated" },
];

/** Rough door-to-door speeds, only to make the distance slider easier to picture. */
const MINUTES_PER_MILE: Partial<Record<Transport, { perMile: number; verb: string }>> = {
  walk: { perMile: 20, verb: "walk" },
  bike: { perMile: 6, verb: "bike ride" },
  drive: { perMile: 3, verb: "drive" },
};

function travelMinutes(transport: Transport, miles: number): string | null {
  const speed = MINUTES_PER_MILE[transport];
  if (!speed) return null; // transit varies too much to guess
  const total = Math.round(miles * speed.perMile);
  if (total < 60) return `${total} min ${speed.verb}`;
  const h = Math.floor(total / 60);
  const m = Math.round((total % 60) / 5) * 5;
  return `${h} hr${m ? ` ${m} min` : ""} ${speed.verb}`;
}

/** Older saved answers → the v2 options shown on screen. */
const normalizeBrew = (b: Brew): Brew => (b === "matcha_tea" ? "matcha" : b === "cold_brew" ? "espresso" : b);

export function OnboardingScreen() {
  const { completeOnboarding, isRetake } = useSession();
  // Multi-select (onboarding v3). All six = "All".
  const [drinks, setDrinks] = useState<DrinkChoice[]>(["espresso"]);
  // Optional ranking: null = not answered yet, false = skipped, true = ranking.
  const [ranking, setRanking] = useState<boolean | null>(null);
  const [order, setOrder] = useState<RankableFactor[]>(DEFAULT_ORDER);
  const [primaryUse, setPrimaryUse] = useState<PreferencesInput["primaryUse"]>("focus_work");
  const [priceTolerance, setPriceTolerance] = useState<PreferencesInput["priceTolerance"]>("$$");
  const [maxDistanceMi, setMaxDistanceMi] = useState(15);
  const [noisePref, setNoisePref] = useState<Noise>("any");
  const [workNeed, setWorkNeed] = useState<WorkNeed>("none");
  const [transport, setTransport] = useState<Transport>("walk");
  const [foodPref, setFoodPref] = useState<Food>("any");
  const [sweetness, setSweetness] = useState<Sweetness>("a_little");
  const [parkingNeed, setParkingNeed] = useState<Parking>("no");
  const [seatingPref, setSeatingPref] = useState<Seating>("either");
  const [dietary, setDietary] = useState<Dietary[]>([]);
  const [onlyNew, setOnlyNew] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Retake: start from the saved answers instead of the defaults.
  useEffect(() => {
    if (!isRetake) return;
    let active = true;
    api
      .getPreferences()
      .then(({ preferences: p }) => {
        if (!active) return;
        const saved = (p.brewPrefs && p.brewPrefs.length > 0 ? p.brewPrefs : [normalizeBrew(p.brewPref)]).filter(
          (d): d is DrinkChoice => (ALL_DRINKS as string[]).includes(d),
        );
        if (saved.length > 0) setDrinks(saved);
        if (p.factorRanking && p.factorRanking.length > 0) {
          const rest = DEFAULT_ORDER.filter((f) => !p.factorRanking!.includes(f));
          setOrder([...p.factorRanking, ...rest]);
          setRanking(true);
        } else {
          setRanking(false);
        }
        setPrimaryUse(p.primaryUse);
        setPriceTolerance(p.priceTolerance);
        setMaxDistanceMi(Math.min(25, Math.max(1, Math.round(p.maxDistanceMi))));
        setDietary(p.dietary);
        if (p.noisePref) setNoisePref(p.noisePref);
        setWorkNeed(p.workNeed ?? (p.needsWifiOutlets ? "wifi_outlets" : "none"));
        if (p.transport) setTransport(p.transport);
        if (p.foodPref) setFoodPref(p.foodPref);
        if (p.sweetness) setSweetness(p.sweetness);
        setParkingNeed(p.parkingNeed ?? (p.transport === "drive" ? "yes" : "no"));
        setSeatingPref(p.seatingPref ?? "either");
        setOnlyNew(p.showVisited === false);
      })
      .catch(() => {
        /* no saved answers yet — keep the defaults */
      });
    return () => {
      active = false;
    };
  }, [isRetake]);

  const allDrinks = drinks.length === ALL_DRINKS.length;
  const toggleDrink = (d: DrinkChoice | "all") => {
    if (d === "all") {
      setDrinks(allDrinks ? ["espresso"] : [...ALL_DRINKS]);
      return;
    }
    setDrinks((prev) => {
      if (prev.includes(d)) return prev.length === 1 ? prev : prev.filter((x) => x !== d); // keep at least one
      return [...prev, d];
    });
  };

  const move = (i: number, by: -1 | 1) =>
    setOrder((prev) => {
      const j = i + by;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  const toggleDietary = (d: Dietary) =>
    setDietary((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.savePreferences({
        brewPref: drinks[0]!,
        brewPrefs: drinks,
        ...(ranking ? { factorRanking: order } : {}),
        primaryUse,
        priceTolerance,
        maxDistanceMi,
        dietary,
        needsWifiOutlets: workNeed === "wifi_outlets",
        noisePref,
        workNeed,
        transport,
        foodPref,
        sweetness,
        parkingNeed,
        seatingPref,
        showVisited: !onlyNew,
      });
      completeOnboarding();
    } catch {
      setError("Couldn't save preferences — check the server and try again.");
    } finally {
      setBusy(false);
    }
  };

  const isLast = step === STEPS.length - 1;
  const minutes = travelMinutes(transport, maxDistanceMi);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.titleRow}>
        {isRetake && (
          <Pressable onPress={completeOnboarding} hitSlop={12} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={colors.accent} />
          </Pressable>
        )}
        <Text style={styles.title}>Your taste</Text>
      </View>

      {/* Progress: three short pages instead of one long scroll. */}
      <View style={styles.progress}>
        <View style={styles.progressBar}>
          {STEPS.map((_, i) => (
            <View key={i} style={[styles.progressSegment, i <= step && styles.progressSegmentDone]} />
          ))}
        </View>
        <Text style={styles.progressLabel}>
          Step {step + 1} of {STEPS.length} · {STEPS[step]}
        </Text>
      </View>

      <ScrollView key={step} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {step === 0 && (
          <>
            <Text style={styles.heading}>What do you usually order?</Text>
            <ChipRow<DrinkChoice | "all">
              options={[{ value: "all", label: "All" }, ...DRINK_OPTIONS]}
              selected={allDrinks ? ["all", ...drinks] : drinks}
              onToggle={toggleDrink}
            />
            <Text style={styles.hint}>
              Pick all that apply. "All" means drink type won't narrow your picks. Non-caffeinated covers juices,
              smoothies and the like.
            </Text>

            <Text style={styles.heading}>How sweet do you like your coffee?</Text>
            <SegmentedToggle
              options={[
                { value: "not_sweet", label: "Not sweet" },
                { value: "a_little", label: "A little" },
                { value: "sweet", label: "Sweet" },
              ]}
              value={sweetness}
              onChange={setSweetness}
              activeColor={colors.accentSoft}
            />
            <Text style={styles.hint}>{SWEETNESS_HINT[sweetness]}</Text>

            <Text style={styles.heading}>Need any of these?</Text>
            <ChipRow
              options={[
                { value: "oat", label: "Oat milk" },
                { value: "almond", label: "Almond milk" },
                { value: "soy", label: "Soy milk" },
                { value: "decaf", label: "Decaf" },
              ]}
              selected={dietary}
              onToggle={toggleDietary}
            />
            <Text style={styles.hint}>Pick any that apply, or skip.</Text>

            <Text style={styles.heading}>Food</Text>
            <ChipRow
              options={[
                { value: "coffee_only", label: "Just drinks" },
                { value: "pastries", label: "Pastries" },
                { value: "meal", label: "A real meal" },
                { value: "any", label: "No preference" },
              ]}
              selected={[foodPref]}
              onToggle={(v) => setFoodPref(v)}
            />
          </>
        )}

        {step === 1 && (
          <>
            <Text style={styles.heading}>Mostly there to…</Text>
            <SegmentedToggle
              options={[
                { value: "focus_work", label: "Study/Work" },
                { value: "social", label: "Chill" },
                { value: "quick_grab", label: "Grab&Go" },
              ]}
              value={primaryUse}
              onChange={setPrimaryUse}
            />

            <Text style={styles.heading}>Noise level</Text>
            <ChipRow
              options={[
                { value: "quiet", label: "Quiet" },
                { value: "some_buzz", label: "Some buzz" },
                { value: "lively", label: "Lively" },
                { value: "any", label: "No preference" },
              ]}
              selected={[noisePref]}
              onToggle={(v) => setNoisePref(v)}
            />

            <Text style={styles.heading}>Where do you like to sit?</Text>
            <ChipRow
              options={[
                { value: "indoor", label: "Inside" },
                { value: "outdoor", label: "Outside" },
                { value: "either", label: "Either" },
              ]}
              selected={[seatingPref]}
              onToggle={(v) => setSeatingPref(v)}
            />

            <Text style={styles.heading}>Wifi & outlets</Text>
            <ChipRow
              options={[
                { value: "none", label: "Don't need" },
                { value: "wifi", label: "Wifi" },
                { value: "wifi_outlets", label: "Wifi + outlets" },
              ]}
              selected={[workNeed]}
              onToggle={(v) => setWorkNeed(v)}
            />

            <Text style={styles.heading}>How much do you usually spend?</Text>
            <SegmentedToggle
              options={[
                { value: "$", label: "$" },
                { value: "$$", label: "$$" },
                { value: "$$$", label: "$$$" },
              ]}
              value={priceTolerance}
              onChange={setPriceTolerance}
              activeColor={colors.accentSoft}
            />
            <Text style={styles.hint}>{PRICE_HINT[priceTolerance]} Cheaper places still show up.</Text>
          </>
        )}

        {step === 2 && (
          <>
            <Text style={styles.heading}>How do you usually get there?</Text>
            <ChipRow
              options={[
                { value: "walk", label: "Walk" },
                { value: "bike", label: "Bike" },
                { value: "transit", label: "Transit" },
                { value: "drive", label: "Drive" },
              ]}
              selected={[transport]}
              onToggle={(v) => {
                setTransport(v);
                if (v === "drive") setParkingNeed("yes");
              }}
            />

            <Text style={styles.heading}>Will you need parking?</Text>
            <SegmentedToggle
              options={[
                { value: "yes", label: "Yes" },
                { value: "sometimes", label: "Sometimes" },
                { value: "no", label: "No" },
              ]}
              value={parkingNeed}
              onChange={setParkingNeed}
              activeColor={colors.accentSoft}
            />
            {parkingNeed !== "no" && (
              <Text style={styles.hint}>We'll favor places with a lot or easy street parking.</Text>
            )}

            <Text style={styles.heading}>How far will you go?</Text>
            <View style={styles.sliderRow}>
              <Text style={styles.sliderEnd}>1</Text>
              <Slider
                style={styles.slider}
                minimumValue={1}
                maximumValue={25}
                step={1}
                value={maxDistanceMi}
                onValueChange={setMaxDistanceMi}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.trackDot}
                thumbTintColor={colors.accent}
              />
              <Text style={styles.sliderEnd}>25</Text>
            </View>
            <Text style={styles.sliderValue}>
              within {maxDistanceMi} {maxDistanceMi === 1 ? "mile" : "miles"}
              {minutes ? ` · about ${minutes}` : ""}
            </Text>

            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.switchLabel}>Only show places I haven't been</Text>
                <Text style={styles.hint}>
                  Turn on to skip shops you've already reviewed. Shops you rated under 5 or said you don't like
                  never come back either way.
                </Text>
              </View>
              <Switch
                value={onlyNew}
                onValueChange={setOnlyNew}
                trackColor={{ true: colors.accent, false: colors.trackDot }}
              />
            </View>
          </>
        )}

        {step === 3 && (
          <>
            <Text style={styles.heading}>Want to rank what matters most to you?</Text>
            <Text style={styles.hint}>
              Optional. Things you put near the top count more when we match shops to you, and your top
              pick leads each explanation. You can change this later in Settings.
            </Text>
            <SegmentedToggle<"yes" | "no" | "none">
              options={[
                { value: "yes", label: "Yes, rank them" },
                { value: "no", label: "Skip" },
              ]}
              value={ranking ? "yes" : ranking === false ? "no" : "none"}
              onChange={(v) => setRanking(v === "yes")}
            />
            {ranking && (
              <View style={styles.rankList}>
                {order.map((f, i) => (
                  <View key={f} style={styles.rankRow}>
                    <Text style={styles.rankNumber}>{i + 1}</Text>
                    <Text style={styles.rankLabel}>{FACTOR_LABELS[f]}</Text>
                    <Pressable
                      onPress={() => move(i, -1)}
                      disabled={i === 0}
                      hitSlop={6}
                      accessibilityLabel={`Move ${FACTOR_LABELS[f]} up`}
                      style={[styles.rankArrow, i === 0 && styles.rankArrowOff]}
                    >
                      <Ionicons name="chevron-up" size={18} color={colors.accent} />
                    </Pressable>
                    <Pressable
                      onPress={() => move(i, 1)}
                      disabled={i === order.length - 1}
                      hitSlop={6}
                      accessibilityLabel={`Move ${FACTOR_LABELS[f]} down`}
                      style={[styles.rankArrow, i === order.length - 1 && styles.rankArrowOff]}
                    >
                      <Ionicons name="chevron-down" size={18} color={colors.accent} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
      <View style={styles.footer}>
        {step > 0 && (
          <Pressable
            onPress={() => setStep((s) => s - 1)}
            style={({ pressed }) => [styles.backStep, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.backStepLabel}>Back</Text>
          </Pressable>
        )}
        <PrimaryButton
          title={isLast ? (busy ? "…" : "Submit") : "Next"}
          onPress={isLast ? submit : () => setStep((s) => s + 1)}
          disabled={busy || (isLast && ranking === null)}
          style={{ flex: 1 }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  backButton: {
    position: "absolute",
    left: spacing.md,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    zIndex: 2,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  heading: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
    marginTop: spacing.sm,
  },
  sliderRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  slider: { flex: 1, height: 32 },
  sliderEnd: { fontFamily: fonts.medium, fontSize: 13, color: colors.textFaint },
  sliderValue: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.sm,
  },
  switchText: { flex: 1, gap: 2, paddingRight: spacing.md },
  switchLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.textSecondary },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  rankList: { gap: spacing.xs, marginTop: spacing.xs },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  rankNumber: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent, width: 18 },
  rankLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  rankArrow: { padding: 4, borderRadius: 8, backgroundColor: colors.panel },
  rankArrowOff: { opacity: 0.3 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
  progress: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs },
  progressBar: { flexDirection: "row", gap: spacing.xs },
  progressSegment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.track },
  progressSegmentDone: { backgroundColor: colors.accent },
  progressLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  backStep: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.track,
    alignItems: "center",
  },
  backStepLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  footer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.track,
  },
});
