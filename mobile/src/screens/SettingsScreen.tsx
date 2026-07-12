/**
 * Settings — account/app actions moved off Profile per standard app
 * conventions: change area, retake the taste quiz, log out.
 */

import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";

function Row({
  icon,
  label,
  hint,
  danger,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <Ionicons
        name={icon}
        size={20}
        color={danger ? colors.danger : colors.accent}
        style={styles.rowIcon}
      />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, danger && { color: colors.danger }]}>{label}</Text>
        {hint && <Text style={styles.rowHint}>{hint}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

export function SettingsScreen() {
  const { clearLocation, editPreferences, signOut } = useSession();

  return (
    <View style={styles.screen}>
      <View style={styles.group}>
        <Row
          icon="location-outline"
          label="Change my area"
          hint="Pick a different neighborhood or re-share your location"
          onPress={clearLocation}
        />
        <View style={styles.divider} />
        <Row
          icon="cafe-outline"
          label="Retake taste quiz"
          hint="Update your brew, strength, syrup, and roast preferences"
          onPress={editPreferences}
        />
      </View>

      <View style={styles.group}>
        <Row icon="log-out-outline" label="Log out" danger onPress={() => void signOut()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.md,
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowIcon: { width: 24 },
  rowLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  rowHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.track, marginLeft: spacing.md + 24 + spacing.sm },
});
