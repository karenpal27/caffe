import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ApiError } from "../api/client";
import { PrimaryButton, SegmentedToggle } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, spacing, radii } from "../theme";

export function AuthScreen() {
  const { signIn, continueAsGuest } = useSession();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim().toLowerCase(), password, mode);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setError("Wrong email or password.");
      else if (e instanceof ApiError && e.status === 409) setError("That email is taken — try logging in.");
      else if (e instanceof ApiError && e.status === 400) setError("Use a valid email and a password of 8+ characters.");
      else setError("Can't reach the server. Is it running?");
    } finally {
      setBusy(false);
    }
  };

  const guest = async () => {
    setBusy(true);
    setError(null);
    try {
      await continueAsGuest();
    } catch {
      setError("Can't reach the server. Is it running?");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.content}>
        <Text style={styles.logo}>Caffe</Text>
        <Text style={styles.tagline}>Coffee that explains itself.</Text>

        <SegmentedToggle
          options={[
            { value: "register", label: "Sign up" },
            { value: "login", label: "Log in" },
          ]}
          value={mode}
          onChange={setMode}
        />

        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.textFaint}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password (8+ characters)"
          placeholderTextColor={colors.textFaint}
          secureTextEntry
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          value={password}
          onChangeText={setPassword}
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <PrimaryButton
          title={busy ? "…" : mode === "register" ? "Create account" : "Log in"}
          onPress={submit}
          disabled={busy || email.length === 0 || password.length < 8}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, justifyContent: "center" },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  logo: {
    fontFamily: fonts.bold,
    fontSize: 40,
    color: colors.accent,
    textAlign: "center",
  },
  tagline: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    marginBottom: spacing.md,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 2,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
});
