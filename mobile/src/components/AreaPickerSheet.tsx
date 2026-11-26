/**
 * In-place area switcher for the home feed. Changing area here updates the
 * session location directly, so the app stays mounted (tabs, map, images)
 * and only the recommendations reload. The full LocationGateScreen is still
 * used on first launch.
 */

import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  openSystemSettings,
  placeLabelFor,
  resolveLocationOrFallback,
  type Coordinates,
} from "../lib/location";
import { NEIGHBORHOODS } from "../lib/neighborhoods";
import { colors, fonts, radii, spacing } from "../theme";

export function AreaPickerSheet({
  visible,
  currentLabel,
  onClose,
  onPick,
}: {
  visible: boolean;
  currentLabel: string | null;
  onClose: () => void;
  onPick: (coords: Coordinates, label: string | undefined) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const useMyLocation = async () => {
    setBusy(true);
    setMessage(null);
    const result = await resolveLocationOrFallback();
    if (result.kind === "gps") {
      const coords = { lat: result.lat, lng: result.lng };
      const label = await placeLabelFor(coords);
      setBusy(false);
      onPick(coords, label ?? undefined);
      return;
    }
    setBusy(false);
    setBlocked(result.kind === "blocked");
    setMessage("Location isn't available. Pick a neighborhood instead.");
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        <Text style={styles.title}>Change area</Text>

        <Pressable
          onPress={useMyLocation}
          disabled={busy}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <Ionicons name="navigate-outline" size={18} color={colors.accent} />
          <Text style={styles.rowLabel}>Use my location</Text>
          {busy && <ActivityIndicator color={colors.accent} />}
        </Pressable>

        {message && <Text style={styles.message}>{message}</Text>}
        {blocked && (
          <Pressable onPress={openSystemSettings}>
            <Text style={styles.settingsLink}>Open Settings to turn on location</Text>
          </Pressable>
        )}

        {NEIGHBORHOODS.map((n) => {
          const current = n.label === currentLabel;
          return (
            <Pressable
              key={n.label}
              onPress={() => onPick(n.coords, n.label)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <Ionicons
                name={current ? "radio-button-on" : "radio-button-off"}
                size={18}
                color={current ? colors.accent : colors.textFaint}
              />
              <Text style={styles.rowLabel}>{n.label}</Text>
            </Pressable>
          );
        })}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)" },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  title: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text, marginBottom: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  rowPressed: { opacity: 0.8 },
  rowLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  message: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  settingsLink: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
});
