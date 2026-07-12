/**
 * Coffee map — ONLY Caffe's coffee shops as pins (no other POIs), your own
 * ☕ rating shown on the selected shop, and one-tap directions via the
 * platform maps app. Uses Apple Maps on iOS / Google Maps on Android
 * through react-native-maps (Expo Go compatible).
 */

import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import { api, type MyReview, type Recommendation } from "../api/client";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";

function openDirections(lat: number, lng: number, name: string): void {
  const label = encodeURIComponent(name);
  const url = Platform.select({
    ios: `http://maps.apple.com/?daddr=${lat},${lng}&q=${label}`,
    default: `geo:${lat},${lng}?q=${lat},${lng}(${label})`,
  });
  void Linking.openURL(url);
}

export function MapScreen() {
  const { location } = useSession();
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [myReviews, setMyReviews] = useState<Map<string, MyReview>>(new Map());
  const [selected, setSelected] = useState<Recommendation | null>(null);

  useEffect(() => {
    api
      .getRecommendations(location ?? undefined)
      .then((r) => setRecs(r.recommendations))
      .catch(() => {});
    api
      .getMyReviews()
      .then((r) => setMyReviews(new Map(r.reviews.map((rev) => [rev.shop_id, rev]))))
      .catch(() => {});
  }, [location]);

  const center = location ?? { lat: 34.1278, lng: -118.2117 };
  const myRating = selected ? myReviews.get(selected.shop.id)?.rating : undefined;

  return (
    <View style={styles.screen}>
      <MapView
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        initialRegion={{
          latitude: center.lat,
          longitude: center.lng,
          latitudeDelta: 0.06,
          longitudeDelta: 0.06,
        }}
        showsUserLocation
        showsPointsOfInterests={false}
        onPress={() => setSelected(null)}
      >
        {recs.map((rec) => (
          <Marker
            key={rec.shop.id}
            coordinate={{ latitude: rec.shop.lat, longitude: rec.shop.lng }}
            pinColor={colors.accent}
            onPress={(e) => {
              e.stopPropagation();
              setSelected(rec);
            }}
          />
        ))}
      </MapView>

      {selected && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardName} numberOfLines={1}>
                {selected.shop.name}
              </Text>
              <Text style={styles.cardMeta}>
                ★ {Number(selected.shop.rating).toFixed(1)} · {selected.shop.price} ·{" "}
                {selected.distanceMi} mi
              </Text>
              {myRating !== undefined && (
                <Text style={styles.cardMine}>Your rating: ☕ {myRating}/10</Text>
              )}
            </View>
            <Pressable onPress={() => setSelected(null)} hitSlop={10}>
              <Ionicons name="close" size={20} color={colors.textFaint} />
            </Pressable>
          </View>
          <Text style={styles.cardReason} numberOfLines={2}>
            {selected.reason}
          </Text>
          <PrimaryButton
            title="Directions"
            onPress={() =>
              openDirections(selected.shop.lat, selected.shop.lng, selected.shop.name)
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  card: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  cardName: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  cardMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  cardMine: { fontFamily: fonts.semibold, fontSize: 13, color: colors.accent, marginTop: 2 },
  cardReason: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
});
