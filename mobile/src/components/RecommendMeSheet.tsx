/**
 * "Recommend me" — quick questions for THIS trip only. The answers ride along
 * on one /recommendations request (server: oneTime) and are never written to
 * the saved taste-quiz preferences.
 */

import Slider from "@react-native-community/slider";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, type OneTimeAnswers, type PreferencesInput } from "../api/client";
import { colors, fonts, spacing } from "../theme";
import { ChipRow, PrimaryButton, SegmentedToggle } from "./ui";

type Use = PreferencesInput["primaryUse"];
type Noise = NonNullable<OneTimeAnswers["noisePref"]>;
type WorkNeed = NonNullable<OneTimeAnswers["workNeed"]>;

export function RecommendMeSheet({
  visible,
  initial,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  /** The answers currently in effect, if a one-time search is already active. */
  initial: OneTimeAnswers | null;
  onClose: () => void;
  onSubmit: (answers: OneTimeAnswers) => void;
}) {
  const [primaryUse, setPrimaryUse] = useState<Use>("focus_work");
  const [maxDistanceMi, setMaxDistanceMi] = useState(5);
  const [noisePref, setNoisePref] = useState<Noise>("any");
  const [workNeed, setWorkNeed] = useState<WorkNeed>("none");
  const [driving, setDriving] = useState(false);

  // Start from the active one-time answers, else from the saved taste quiz.
  useEffect(() => {
    if (!visible) return;
    const apply = (a: OneTimeAnswers) => {
      if (a.primaryUse) setPrimaryUse(a.primaryUse);
      if (a.maxDistanceMi !== undefined) setMaxDistanceMi(Math.min(25, Math.max(1, Math.round(a.maxDistanceMi))));
      if (a.noisePref) setNoisePref(a.noisePref);
      if (a.workNeed) setWorkNeed(a.workNeed);
      if (a.driving !== undefined) setDriving(a.driving);
    };
    if (initial) {
      apply(initial);
      return;
    }
    let active = true;
    api
      .getPreferences()
      .then(({ preferences: p }) => {
        if (!active) return;
        apply({
          primaryUse: p.primaryUse,
          maxDistanceMi: p.maxDistanceMi,
          noisePref: p.noisePref ?? "any",
          workNeed: p.workNeed ?? (p.needsWifiOutlets ? "wifi_outlets" : "none"),
          driving: p.parkingNeed ? p.parkingNeed === "yes" : p.transport === "drive",
        });
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      active = false;
    };
  }, [visible, initial]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <View style={styles.headerSide}>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={styles.cancel} numberOfLines={1}>
                Cancel
              </Text>
            </Pressable>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            Recommend me
          </Text>
          <View style={styles.headerSide} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.note}>Just for this search — your saved taste quiz won't change.</Text>

          <Text style={styles.heading}>What's this trip for?</Text>
          <SegmentedToggle
            options={[
              { value: "focus_work", label: "Study/Work" },
              { value: "social", label: "Chill" },
              { value: "quick_grab", label: "Grab&Go" },
            ]}
            value={primaryUse}
            onChange={setPrimaryUse}
          />

          <Text style={styles.heading}>How far will you go?</Text>
          <View style={styles.sliderRow}>
            <Text style={styles.sliderEnd}>1</Text>
            <Slider
              style={{ flex: 1 }}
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

          <Text style={styles.heading}>Noise level</Text>
          <ChipRow
            options={[
              { value: "quiet", label: "Quiet" },
              { value: "some_buzz", label: "Some buzz" },
              { value: "lively", label: "Lively" },
              { value: "any", label: "No preference" },
            ]}
            selected={[noisePref]}
            onToggle={setNoisePref}
          />

          <Text style={styles.heading}>Wifi & outlets</Text>
          <ChipRow
            options={[
              { value: "none", label: "Don't need" },
              { value: "wifi", label: "Wifi" },
              { value: "wifi_outlets", label: "Wifi + outlets" },
            ]}
            selected={[workNeed]}
            onToggle={setWorkNeed}
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>I'm driving</Text>
              <Text style={styles.hint}>We'll favor places with parking.</Text>
            </View>
            <Switch
              value={driving}
              onValueChange={setDriving}
              trackColor={{ true: colors.accent, false: colors.trackDot }}
            />
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <PrimaryButton
            title="Show my picks"
            onPress={() => onSubmit({ primaryUse, maxDistanceMi, noisePref, workNeed, driving })}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  // Equal-width sides keep the title centered; Cancel sizes to its text.
  headerSide: { flex: 1, alignItems: "flex-start" },
  cancel: { fontFamily: fonts.medium, fontSize: 15, color: colors.accent },
  title: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  heading: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.text,
    marginTop: spacing.md,
  },
  sliderRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sliderEnd: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  sliderValue: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent, textAlign: "center" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md },
  switchLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
});
