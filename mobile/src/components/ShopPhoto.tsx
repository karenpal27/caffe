/**
 * Shop image: the bundled photo when one exists (assets/shops), otherwise a
 * branded tile (panel color + cafe icon + name). Local only, so cards render
 * instantly with no network fetch.
 */

import { Ionicons } from "@expo/vector-icons";
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { shopPhoto } from "../lib/shopPhotos";
import { colors, fonts, spacing } from "../theme";

export function ShopPhoto({
  name,
  style,
  compact = false,
}: {
  name: string;
  style: StyleProp<ImageStyle>;
  /** Small thumbnails: icon only, no name. */
  compact?: boolean;
}) {
  const source = shopPhoto(name);
  if (source) {
    return <Image source={source} style={style} resizeMode="cover" accessibilityLabel={`Photo of ${name}`} />;
  }
  return (
    <View style={[style as StyleProp<ViewStyle>, styles.fallback]} accessibilityLabel={name}>
      <Ionicons name="cafe-outline" size={compact ? 20 : 34} color={colors.accent} />
      {!compact && (
        <Text style={styles.fallbackName} numberOfLines={1}>
          {name}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: "#e9d9cd",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  fallbackName: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
});
