/**
 * Settings — account/app actions moved off Profile per standard app
 * conventions: change area, retake the taste quiz, log out.
 */

import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "../api/client";
import { PrimaryButton } from "../components/ui";
import { TEST_ARMS, useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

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
  const { clearLocation, editPreferences, signOut, testVariant, setTestVariant } = useSession();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, "Settings">>();
  const [feedback, setFeedback] = useState("");
  const [feedbackState, setFeedbackState] = useState<"idle" | "busy" | "sent" | "error">(
    "idle",
  );

  const sendFeedback = async () => {
    if (feedback.trim().length < 3) return;
    setFeedbackState("busy");
    try {
      await api.sendFeedback(feedback.trim());
      setFeedback("");
      setFeedbackState("sent");
      setTimeout(() => setFeedbackState("idle"), 2500);
    } catch {
      setFeedbackState("error");
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen}>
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
          hint="Update your drink, noise, wifi, food and travel preferences"
          onPress={editPreferences}
        />
        <View style={styles.divider} />
        <Row
          icon="thumbs-down-outline"
          label="Shops you didn't like"
          hint="Never recommended to you. Let one back in from here."
          onPress={() => navigation.navigate("DislikedShops")}
        />
      </View>

      {/* User testing — facilitator only. Pick which algorithm drives the
          feed; participants see only the blind letter (A/B/C). */}
      <View style={[styles.group, styles.feedbackGroup]}>
        <Text style={styles.feedbackHeading}>User testing</Text>
        <Text style={styles.feedbackHint}>
          Choose the algorithm behind the home feed. While one is on, the feed asks
          "How well do these picks fit you?" and every rating and tap is tagged with it.
          Long-press the "Test" tag on the home feed to switch to the next one.
        </Text>
        <View style={styles.armList}>
          <Pressable
            onPress={() => setTestVariant(null)}
            style={[styles.arm, testVariant === null && styles.armActive]}
          >
            <Text style={[styles.armLetter, testVariant === null && styles.armLetterActive]}>—</Text>
            <Text style={styles.armName}>Off (normal app)</Text>
          </Pressable>
          {TEST_ARMS.map((arm) => {
            const active = testVariant === arm.variant;
            return (
              <Pressable
                key={arm.variant}
                onPress={() => setTestVariant(arm.variant)}
                style={[styles.arm, active && styles.armActive]}
              >
                <Text style={[styles.armLetter, active && styles.armLetterActive]}>{arm.label}</Text>
                <Text style={styles.armName}>{arm.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Ideas & requests — lands in the founder dashboard, not the app */}
      <View style={[styles.group, styles.feedbackGroup]}>
        <Text style={styles.feedbackHeading}>Have an idea?</Text>
        <Text style={styles.feedbackHint}>
          Tell us what Caffe should do next — every note gets read.
        </Text>
        <TextInput
          style={styles.feedbackInput}
          placeholder="I wish Caffe could…"
          placeholderTextColor={colors.textFaint}
          value={feedback}
          onChangeText={setFeedback}
          multiline
        />
        <PrimaryButton
          title={
            feedbackState === "busy"
              ? "…"
              : feedbackState === "sent"
                ? "Sent — thank you! ☕"
                : "Send feedback"
          }
          onPress={() => void sendFeedback()}
          disabled={feedbackState === "busy" || feedback.trim().length < 3}
        />
        {feedbackState === "error" && (
          <Text style={styles.feedbackError}>Couldn't send — try again.</Text>
        )}
      </View>

      <View style={styles.group}>
        <Row icon="log-out-outline" label="Log out" danger onPress={() => void signOut()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  screen: {
    flexGrow: 1,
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
  feedbackGroup: { padding: spacing.md, gap: spacing.sm },
  feedbackHeading: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  feedbackHint: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  feedbackInput: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    padding: spacing.md,
    minHeight: 80,
    textAlignVertical: "top",
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  armList: { gap: spacing.xs },
  arm: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.track,
  },
  armActive: { borderColor: colors.accent, backgroundColor: "#fdf4ee" },
  armLetter: { fontFamily: fonts.bold, fontSize: 15, color: colors.textMuted, width: 18, textAlign: "center" },
  armLetterActive: { color: colors.accent },
  armName: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  feedbackError: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
});
