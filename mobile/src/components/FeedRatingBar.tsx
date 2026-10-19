/**
 * User testing: one satisfaction question per feed — "How well do these picks
 * fit you?" on a 1–5 scale, with an optional note. Shown only while a test
 * algorithm is selected in Settings. Resets whenever `feedKey` changes (a new
 * feed was loaded), so each feed a participant sees can get its own rating.
 */

import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, fonts, radii, spacing } from "../theme";
import { PrimaryButton } from "./ui";

type Phase = "asking" | "sending" | "thanks" | "done" | "error";

export function FeedRatingBar({
  feedKey,
  armLabel,
  onSubmit,
}: {
  feedKey: number;
  /** Blind label, e.g. "A". */
  armLabel: string;
  onSubmit: (rating: number, comment: string) => Promise<void>;
}) {
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("asking");

  useEffect(() => {
    setRating(null);
    setComment("");
    setPhase("asking");
  }, [feedKey]);

  useEffect(() => {
    if (phase !== "thanks") return;
    const t = setTimeout(() => setPhase("done"), 1800);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "done") return null;

  const submit = async () => {
    if (rating === null) return;
    setPhase("sending");
    try {
      await onSubmit(rating, comment.trim());
      setPhase("thanks");
    } catch {
      setPhase("error");
    }
  };

  if (phase === "thanks") {
    return (
      <View style={styles.bar}>
        <Text style={styles.thanks}>Thanks — rating saved ✓</Text>
      </View>
    );
  }

  return (
    <View style={styles.bar}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>How well do these picks fit you?</Text>
        <Text style={styles.tag}>Test {armLabel}</Text>
      </View>
      <View style={styles.scale}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => setRating(n)}
            style={[styles.dot, rating === n && styles.dotActive]}
            hitSlop={4}
          >
            <Text style={[styles.dotLabel, rating === n && styles.dotLabelActive]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.ends}>
        <Text style={styles.endLabel}>Not at all</Text>
        <Text style={styles.endLabel}>Perfectly</Text>
      </View>
      {rating !== null && (
        <View style={styles.actions}>
          <Pressable onPress={() => setNoteOpen(true)} hitSlop={8}>
            <Text style={styles.link}>{comment ? "Edit note" : "Add a note"}</Text>
          </Pressable>
          <Pressable
            onPress={() => void submit()}
            disabled={phase === "sending"}
            style={({ pressed }) => [styles.submit, (pressed || phase === "sending") && { opacity: 0.8 }]}
          >
            <Text style={styles.submitLabel}>{phase === "sending" ? "…" : "Submit"}</Text>
          </Pressable>
        </View>
      )}
      {phase === "error" && <Text style={styles.error}>Couldn't save — tap Submit again.</Text>}

      <Modal visible={noteOpen} transparent animationType="fade" onRequestClose={() => setNoteOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.backdrop}
        >
          <View style={styles.noteCard}>
            <Text style={styles.title}>What fit or didn't fit?</Text>
            <TextInput
              style={styles.noteInput}
              placeholder="Optional"
              placeholderTextColor={colors.textFaint}
              value={comment}
              onChangeText={setComment}
              multiline
              autoFocus
              maxLength={1000}
            />
            <PrimaryButton title="Done" onPress={() => setNoteOpen(false)} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  tag: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.accentPressed,
    backgroundColor: colors.panel,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  scale: { flexDirection: "row", justifyContent: "space-between" },
  dot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.track,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  dotActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  dotLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  dotLabelActive: { color: "#ffffff" },
  ends: { flexDirection: "row", justifyContent: "space-between" },
  endLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.textFaint },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  link: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
  submit: {
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  submitLabel: { fontFamily: fonts.semibold, fontSize: 14, color: "#ffffff" },
  thanks: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, textAlign: "center" },
  error: { fontFamily: fonts.medium, fontSize: 12, color: colors.danger },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  noteCard: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  noteInput: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    padding: spacing.md,
    minHeight: 90,
    textAlignVertical: "top",
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
});
