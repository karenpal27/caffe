/**
 * Shop image: your bundled photo first, else a live Google photo (with the
 * required photographer credit + "Google Maps"), else a branded tile (panel
 * color + cafe icon + name). See lib/shopPhotos.ts.
 *
 * Google photos are skipped for compact thumbnails: there's no room for the
 * credit Google requires next to the photo.
 */

import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Image,
  Linking,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { shopPhoto, useGooglePhoto } from "../lib/shopPhotos";
import { colors, fonts, spacing } from "../theme";

export function ShopPhoto({
  name,
  shopId,
  style,
  compact = false,
  linkCredit = false,
}: {
  name: string;
  /** Pass to allow a live Google photo when there's no bundled one. */
  shopId?: string;
  style: StyleProp<ImageStyle>;
  /** Small thumbnails: icon only, no name, no Google photo. */
  compact?: boolean;
  /** Make the photographer credit tappable (use outside tappable cards). */
  linkCredit?: boolean;
}) {
  const bundled = shopPhoto(name);
  const google = useGooglePhoto(shopId, !bundled && !compact);
  const [failed, setFailed] = useState(false);

  if (bundled) {
    return <Image source={bundled} style={style} resizeMode="cover" accessibilityLabel={`Photo of ${name}`} />;
  }

  if (google && !failed) {
    const credit = google.authorName ? `Photo: ${google.authorName} · Google Maps` : "Photo: Google Maps";
    return (
      <View style={[style as StyleProp<ViewStyle>, styles.frame]}>
        <Image
          source={{ uri: google.photoUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
          accessibilityLabel={`Photo of ${name}`}
        />
        <Text
          style={styles.credit}
          numberOfLines={1}
          onPress={linkCredit && google.authorUri ? () => void Linking.openURL(google.authorUri!) : undefined}
        >
          {credit}
        </Text>
      </View>
    );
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
  frame: { overflow: "hidden", justifyContent: "flex-end" },
  credit: {
    alignSelf: "flex-start",
    margin: spacing.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.5)",
    color: "#ffffff",
    fontFamily: fonts.regular,
    fontSize: 10,
    maxWidth: "90%",
  },
  fallback: {
    backgroundColor: colors.panel,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  fallbackName: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
});
