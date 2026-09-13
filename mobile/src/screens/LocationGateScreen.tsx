/**
 * Location gate (AGENTS.md §5.1b): request foreground location when it's
 * needed — right before Discover — and never dead-end. Denied → manual
 * neighborhood pick or Oxy fallback; blocked → deep-link to Settings.
 */

import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import {
  openSystemSettings,
  placeLabelFor,
  resolveLocationIfGranted,
  resolveLocationOrFallback,
  OXY_FALLBACK,
  type Coordinates,
} from "../lib/location";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";

const NEIGHBORHOODS: { label: string; coords: Coordinates }[] = [
  { label: "Occidental / Eagle Rock", coords: OXY_FALLBACK },
  { label: "Highland Park", coords: { lat: 34.111, lng: -118.192 } },
  { label: "Silver Lake", coords: { lat: 34.087, lng: -118.27 } },
  { label: "Pasadena", coords: { lat: 34.1466, lng: -118.1445 } },
  { label: "Downtown LA", coords: { lat: 34.048, lng: -118.254 } },
  { label: "Seattle — Capitol Hill", coords: { lat: 47.6205, lng: -122.3253 } },
  { label: "Seattle — Downtown", coords: { lat: 47.6113, lng: -122.337 } },
];

export function LocationGateScreen() {
  const { setLocation, locationPickerRequested, canCancelLocation, cancelLocationChange } =
    useSession();
  // When the user explicitly asked to change area, open with the picker
  // visible and DON'T silently re-resolve GPS (that would bounce them
  // straight back to the feed).
  const [asked, setAsked] = useState(locationPickerRequested);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  // While we silently check for an existing grant, show a spinner instead of
  // the gate — returning users go straight to the home feed.
  const [checking, setChecking] = useState(!locationPickerRequested);

  useEffect(() => {
    if (locationPickerRequested) return;
    let active = true;
    resolveLocationIfGranted()
      .then(async (coords) => {
        if (!active) return;
        if (coords) {
          const label = await placeLabelFor(coords);
          if (active) setLocation(coords, label ?? undefined);
        } else {
          setChecking(false);
        }
      })
      .catch(() => active && setChecking(false));
    return () => {
      active = false;
    };
  }, [setLocation, locationPickerRequested]);

  const requestLocation = async () => {
    setBusy(true);
    const result = await resolveLocationOrFallback();
    setBusy(false);
    if (result.kind === "gps") {
      const coords = { lat: result.lat, lng: result.lng };
      const label = await placeLabelFor(coords);
      setLocation(coords, label ?? undefined);
      return; // session phase flips the navigator to Discover
    }
    setAsked(true);
    setBlocked(result.kind === "blocked");
  };

  if (checking) {
    return (
      <View style={styles.screen}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Reached from the feed's "change area" → let the user back out without
          being forced to pick. Hidden on first launch (nowhere to go back to). */}
      {canCancelLocation && (
        <Pressable onPress={cancelLocationChange} hitSlop={12} style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={colors.accent} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
      )}
      <View style={styles.content}>
        <Text style={styles.emoji}>📍</Text>
        <Text style={styles.title}>Coffee near you</Text>
        <Text style={styles.body}>
          Caffe ranks shops around wherever you are. Your location is used only
          while you're in the app and is never stored.
        </Text>

        <PrimaryButton
          title={busy ? "…" : "Use my location"}
          onPress={requestLocation}
          disabled={busy}
        />

        {blocked && (
          <Pressable onPress={openSystemSettings} style={styles.settingsLink}>
            <Text style={styles.settingsText}>
              Location is off for Caffe — open Settings to enable it
            </Text>
          </Pressable>
        )}

        {asked && (
          <View style={styles.pickerBlock}>
            <Text style={styles.pickerHeading}>Or pick a neighborhood:</Text>
            {NEIGHBORHOODS.map((n) => (
              <Pressable
                key={n.label}
                onPress={() => setLocation(n.coords, n.label)}
                style={styles.neighborhood}
              >
                <Text style={styles.neighborhoodLabel}>{n.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, justifyContent: "center" },
  back: {
    position: "absolute",
    top: 56,
    left: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
  },
  backText: { fontFamily: fonts.medium, fontSize: 16, color: colors.accent },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  emoji: { fontSize: 44, textAlign: "center" },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    color: colors.text,
    textAlign: "center",
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  settingsLink: { alignItems: "center", padding: spacing.sm },
  settingsText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.accent,
    textAlign: "center",
  },
  pickerBlock: { gap: spacing.sm },
  pickerHeading: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  neighborhood: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  neighborhoodLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
});
