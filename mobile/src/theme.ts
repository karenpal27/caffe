/**
 * Design tokens — ground truth is mobile/design-reference/:
 * the comps report design system (font Sora, accent #c67c4e, panel #e9d9cd)
 * plus exact values from the Figma Make source of the recommendation screen.
 */

export const colors = {
  accent: "#c67c4e", // primary buttons, active toggle, slider fill
  accentPressed: "#b36d42",
  accentSoft: "#dbbfad", // secondary active pill (Iced/Hot)
  panel: "#e9d9cd", // warm panel background from the prototype
  background: "#f9f9f9", // screen background
  surface: "#ffffff", // cards, inputs
  track: "#ededed", // segmented-toggle track
  trackDot: "#e5e5e5", // slider rail
  text: "#242424",
  textSecondary: "#333333",
  textMuted: "#666666",
  textFaint: "#999999",
  danger: "#d4183d",
} as const;

export const radii = {
  sm: 8,
  md: 12, // rounded-xl in the prototype
  lg: 16, // rounded-2xl (submit button)
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24, // px-6 screen gutter in the prototype
  xl: 32,
} as const;

export const fonts = {
  regular: "Sora_400Regular",
  medium: "Sora_500Medium",
  semibold: "Sora_600SemiBold",
  bold: "Sora_700Bold",
} as const;

export const type = {
  title: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text },
  heading: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 15, color: colors.textSecondary },
  label: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  small: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
} as const;
