import { StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, spacing } from "../theme";

export function ProfileScreen() {
  const { signOut } = useSession();
  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>Profile</Text>
      <Text style={styles.body}>
        Saved shops and preference editing land here in a future pass.
      </Text>
      <PrimaryButton title="Log out" onPress={() => void signOut()} />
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
  heading: { fontFamily: fonts.semibold, fontSize: 22, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
});
