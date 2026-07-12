/**
 * Preference quiz — the cold-start input (AGENTS.md §5.1), styled after the
 * prototype's Coffee/Shop recommendation screens (design-reference:
 * coffee-prefs.png, shop-prefs.png — toggle track, section headings,
 * #c67c4e submit bar).
 */

import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, type PreferencesInput } from "../api/client";
import { ChipRow, DropdownField, PrimaryButton, SegmentedToggle } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, spacing } from "../theme";

type Dietary = PreferencesInput["dietary"][number];

export function OnboardingScreen() {
  const { completeOnboarding, isRetake } = useSession();
  const [brewPref, setBrewPref] = useState<PreferencesInput["brewPref"]>("espresso");
  const [primaryUse, setPrimaryUse] = useState<PreferencesInput["primaryUse"]>("focus_work");
  const [priceTolerance, setPriceTolerance] = useState<PreferencesInput["priceTolerance"]>("$$");
  const [maxDistanceMi, setMaxDistanceMi] = useState(15);
  const [dietary, setDietary] = useState<Dietary[]>([]);
  const [needsWifiOutlets, setNeedsWifiOutlets] = useState(false);
  // Drink preferences — the Figma coffee-prefs screen fields.
  const [coffeeStrength, setCoffeeStrength] = useState(2);
  const [temp, setTemp] = useState<NonNullable<PreferencesInput["temp"]>>("iced");
  const [syrup, setSyrup] = useState<PreferencesInput["syrup"] | null>(null);
  const [milk, setMilk] = useState<PreferencesInput["milk"] | null>(null);
  const [roast, setRoast] = useState<PreferencesInput["roast"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDietary = (d: Dietary) =>
    setDietary((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.savePreferences({
        brewPref,
        primaryUse,
        priceTolerance,
        maxDistanceMi,
        dietary,
        needsWifiOutlets,
        coffeeStrength,
        temp,
        ...(syrup ? { syrup } : {}),
        ...(milk ? { milk } : {}),
        ...(roast ? { roast } : {}),
      });
      completeOnboarding();
    } catch {
      setError("Couldn't save preferences — check the server and try again.");
    } finally {
      setBusy(false);
    }
  };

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
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>What do you drink?</Text>
        <ChipRow
          options={[
            { value: "espresso", label: "Espresso" },
            { value: "pour_over_filter", label: "Pour-over" },
            { value: "milk_based", label: "Milk drinks" },
            { value: "matcha_tea", label: "Matcha & tea" },
            { value: "cold_brew", label: "Cold brew" },
          ]}
          selected={[brewPref]}
          onToggle={(v) => setBrewPref(v)}
        />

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

        <Text style={styles.heading}>Pricing</Text>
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

        <Text style={styles.heading}>Distance</Text>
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
        <Text style={styles.sliderValue}>within {maxDistanceMi} miles</Text>

        <Text style={styles.heading}>Coffee Strength</Text>
        <View style={styles.sliderRow}>
          <Text style={styles.sliderEnd}>X</Text>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={4}
            step={1}
            value={coffeeStrength}
            onValueChange={setCoffeeStrength}
            minimumTrackTintColor={colors.accent}
            maximumTrackTintColor={colors.trackDot}
            thumbTintColor={colors.accent}
          />
          <Text style={styles.sliderEnd}>XX</Text>
        </View>

        <Text style={styles.heading}>Temp</Text>
        <SegmentedToggle
          options={[
            { value: "iced", label: "Iced" },
            { value: "hot", label: "Hot" },
          ]}
          value={temp}
          onChange={setTemp}
          activeColor={colors.accentSoft}
        />

        <DropdownField
          label="Syrup"
          placeholder="Select Syrup"
          options={[
            { value: "none", label: "None" },
            { value: "vanilla", label: "Vanilla" },
            { value: "caramel", label: "Caramel" },
            { value: "lavender", label: "Lavender" },
          ]}
          value={syrup ?? null}
          onChange={setSyrup}
        />

        <DropdownField
          label="Milk"
          placeholder="Select Milk"
          options={[
            { value: "regular", label: "Regular" },
            { value: "almond", label: "Almond" },
            { value: "soy", label: "Soy" },
            { value: "oat", label: "Oat" },
          ]}
          value={milk ?? null}
          onChange={setMilk}
        />

        <DropdownField
          label="Roast"
          placeholder="Select Roast Type"
          options={[
            { value: "light", label: "Light" },
            { value: "medium", label: "Medium" },
            { value: "medium_dark", label: "Medium/Dark" },
            { value: "dark", label: "Dark" },
          ]}
          value={roast ?? null}
          onChange={setRoast}
        />

        <Text style={styles.heading}>Dietary</Text>
        <ChipRow
          options={[
            { value: "oat", label: "Oat" },
            { value: "almond", label: "Almond" },
            { value: "soy", label: "Soy" },
            { value: "decaf", label: "Decaf" },
          ]}
          selected={dietary}
          onToggle={toggleDietary}
        />

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>I need wifi + outlets</Text>
          <Switch
            value={needsWifiOutlets}
            onValueChange={setNeedsWifiOutlets}
            trackColor={{ true: colors.accent, false: colors.trackDot }}
          />
        </View>

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
      <View style={styles.footer}>
        <PrimaryButton title={busy ? "…" : "Submit"} onPress={submit} disabled={busy} />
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
  switchLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.textSecondary },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.track,
  },
});
