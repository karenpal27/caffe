/**
 * Small shared primitives styled to the prototype
 * (mobile/design-reference/source/coffee-recommendation-screen.tsx).
 */

import { useState } from "react";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { colors, fonts, radii, spacing } from "../theme";

/** The prototype's pill toggle: #ededed track, #c67c4e active segment. */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  activeColor = colors.accent,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  activeColor?: string;
}) {
  return (
    <View style={styles.track}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[styles.segment, active && { backgroundColor: activeColor }]}
          >
            <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Multi-select chip row (dietary, vibes). */
export function ChipRow<T extends string>({
  options,
  selected,
  onToggle,
}: {
  options: { value: T; label: string }[];
  selected: T[];
  onToggle: (v: T) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((opt) => {
        const active = selected.includes(opt.value);
        return (
          <Pressable
            key={opt.value}
            onPress={() => onToggle(opt.value)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Prototype dropdown (Figma coffee-prefs screen): label, white rounded row
 * with placeholder + chevron, options expand inline.
 */
export function DropdownField<T extends string>({
  label,
  placeholder,
  options,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <View style={styles.dropdownBlock}>
      <Text style={styles.dropdownLabel}>{label}</Text>
      <Pressable style={styles.dropdownRow} onPress={() => setOpen(!open)}>
        <Text style={selected ? styles.dropdownValue : styles.dropdownPlaceholder}>
          {selected?.label ?? placeholder}
        </Text>
        <Text style={[styles.dropdownChevron, open && { transform: [{ rotate: "180deg" }] }]}>
          ⌄
        </Text>
      </Pressable>
      {open && (
        <View style={styles.dropdownOptions}>
          {options.map((opt) => (
            <Pressable
              key={opt.value}
              style={styles.dropdownOption}
              onPress={() => {
                onChange(opt.value);
                setOpen(false);
              }}
            >
              <Text
                style={[
                  styles.dropdownValue,
                  opt.value === value && { color: colors.accent },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Full-width #c67c4e submit button, rounded-2xl like the prototype. */
export function PrimaryButton({
  title,
  onPress,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primaryButton,
        pressed && { backgroundColor: colors.accentPressed },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      <Text style={styles.primaryButtonLabel}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    backgroundColor: colors.track,
    borderRadius: radii.md,
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    alignItems: "center",
  },
  segmentLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  segmentLabelActive: { color: "#ffffff" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.track,
  },
  chipActive: { borderColor: colors.accent, backgroundColor: "#fdf4ee" },
  chipLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  chipLabelActive: { color: colors.accent },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  primaryButtonLabel: { fontFamily: fonts.semibold, fontSize: 16, color: "#ffffff" },
  dropdownBlock: { gap: spacing.xs },
  dropdownLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  dropdownRow: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  dropdownValue: { fontFamily: fonts.regular, fontSize: 15, color: colors.textSecondary },
  dropdownPlaceholder: { fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted },
  dropdownChevron: { fontSize: 16, color: colors.textMuted },
  dropdownOptions: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.track,
    overflow: "hidden",
  },
  dropdownOption: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.track,
  },
});
