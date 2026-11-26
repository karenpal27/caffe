/**
 * "How am I being recommended?" — opened from the ⓘ next to Score breakdown.
 * User-testing feedback (Nov 2026): people wanted to know what each bar means
 * and where the data comes from. Plain language; doesn't name the A/B/C
 * algorithms, so it is safe to show during the blind comparison.
 */

import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, fonts, radii, spacing } from "../theme";
import { CONFIDENCE_INFO } from "./RecommendationReason";

const BARS: { label: string; text: string }[] = [
  { label: "Matches your taste", text: "How many of this shop's features match your quiz answers, counting the things you ranked as most important more." },
  { label: "Rating quality", text: "Its public star rating, adjusted so a shop with a few 5-star reviews doesn't outrank one with hundreds of great ones." },
  { label: "Fits your context", text: "Practical needs you told us about, like wifi or oat milk." },
  { label: "Similar users", text: "Whether people whose answers and visits overlap with yours went here. This grows as more people use Caffe." },
  { label: "Distance factor", text: "Closer shops count more, within the distance you said you'd go." },
];

const SOURCES: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: "person-outline", text: "Your quiz answers, your ranking of what matters most, and what you save, dismiss and review in Caffe." },
  { icon: "people-outline", text: "Other Caffe users' visits, without names." },
  { icon: "navigate-outline", text: "Your location, only to measure distance. It isn't stored." },
];

export function HowItWorksSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Text style={styles.title}>How you're being recommended</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.lead}>
            Each shop gets a score from the signals below. The bars on a shop's page show how much each one
            counted for you.
          </Text>

          <Text style={styles.section}>What the bars mean</Text>
          {BARS.map((b) => (
            <View key={b.label} style={styles.item}>
              <Text style={styles.itemLabel}>{b.label}</Text>
              <Text style={styles.itemText}>{b.text}</Text>
            </View>
          ))}
          <Text style={styles.note}>
            Some versions of Caffe rank only by where people like you have gone. Then only "Similar users" and
            "Distance factor" fill in, and the rest show 0.
          </Text>

          <Text style={styles.section}>The confidence tag</Text>
          <Text style={styles.itemText}>
            Each card says how much evidence is behind it. It rises as you tap, save, dismiss and review shops. A
            pick that's clearly weaker than your best matches shows one level lower.
          </Text>
          {Object.values(CONFIDENCE_INFO).map((c) => (
            <View key={c.label} style={styles.item}>
              <View style={styles.levelRow}>
                <View style={styles.levelMeter}>
                  {[1, 2, 3, 4].map((n) => (
                    <View key={n} style={[styles.levelDot, { backgroundColor: n <= c.level ? c.fg : colors.track }]} />
                  ))}
                </View>
                <Text style={[styles.itemLabel, { color: c.fg }]}>{c.label}</Text>
              </View>
              <Text style={styles.itemText}>{c.meaning}</Text>
            </View>
          ))}

          <Text style={styles.section}>Where the data comes from</Text>
          {SOURCES.map((s) => (
            <View key={s.text} style={styles.sourceRow}>
              <Ionicons name={s.icon} size={18} color={colors.accent} style={{ marginTop: 1 }} />
              <Text style={[styles.itemText, { flex: 1 }]}>{s.text}</Text>
            </View>
          ))}

          <Text style={styles.section}>What Caffe doesn't do</Text>
          <Text style={styles.itemText}>
            No shop pays to be shown, and your data is never sold.
          </Text>
        </ScrollView>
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
  title: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text, flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  lead: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  section: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, marginTop: spacing.md },
  item: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.md, gap: 2 },
  itemLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  itemText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint, lineHeight: 17 },
  sourceRow: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  levelRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  levelMeter: { flexDirection: "row", gap: 3 },
  levelDot: { width: 6, height: 6, borderRadius: 3 },
});
