/**
 * Coffee map — Caffe's own ranked shops as pins (accent ☕), plus an optional
 * "Live nearby" layer of real coffee shops from Google Places (teal pins),
 * fetched through our server proxy. Your own ☕ rating shows on a selected seed
 * shop; one-tap directions via the platform maps app. Uses Apple Maps on iOS /
 * Google Maps on Android through react-native-maps (Expo Go compatible).
 *
 * The live layer is OFF by default and only fetches when toggled on — Places
 * calls cost money, so we don't hit Google on every map open (AGENTS.md §8).
 */

import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import { api, ApiError, type MyReview, type NearbyPlace, type Recommendation } from "../api/client";
import { PrimaryButton } from "../components/ui";
import { useSession } from "../state/session";
import { colors, fonts, radii, spacing } from "../theme";

// Live-Places pins are teal to read as clearly distinct from the accent ☕
// pins of Caffe's own ranked shops.
const LIVE_PIN = "#3b7a6b";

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

  // Live Google Places layer.
  const [showLive, setShowLive] = useState(false);
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlace | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const center = location ?? { lat: 34.1278, lng: -118.2117 };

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

  // Fetch the live layer only while it's toggled on; refetch if location moves.
  useEffect(() => {
    if (!showLive) return;
    let cancelled = false;
    setLiveError(null);
    api
      .getNearbyPlaces(center)
      .then((r) => {
        if (!cancelled) setPlaces(r.places);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPlaces([]);
        setLiveError(
          err instanceof ApiError && err.status === 503
            ? "Live search isn't configured yet."
            : "Couldn't load live results.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [showLive, center.lat, center.lng]);

  function toggleLive(): void {
    setSelectedPlace(null);
    setShowLive((v) => !v);
  }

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
        onPress={() => {
          setSelected(null);
          setSelectedPlace(null);
        }}
      >
        {recs.map((rec) => (
          <Marker
            key={rec.shop.id}
            coordinate={{ latitude: rec.shop.lat, longitude: rec.shop.lng }}
            pinColor={colors.accent}
            onPress={(e) => {
              e.stopPropagation();
              setSelectedPlace(null);
              setSelected(rec);
            }}
          />
        ))}

        {showLive &&
          places.map((place) => (
            <Marker
              key={place.placeId}
              coordinate={{ latitude: place.lat, longitude: place.lng }}
              pinColor={LIVE_PIN}
              onPress={(e) => {
                e.stopPropagation();
                setSelected(null);
                setSelectedPlace(place);
              }}
            />
          ))}
      </MapView>

      {/* Live-nearby toggle */}
      <Pressable
        style={[styles.liveToggle, showLive && styles.liveToggleOn]}
        onPress={toggleLive}
      >
        <Ionicons
          name="location"
          size={15}
          color={showLive ? colors.surface : LIVE_PIN}
        />
        <Text style={[styles.liveToggleText, showLive && styles.liveToggleTextOn]}>
          Live nearby
        </Text>
      </Pressable>

      {showLive && liveError && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{liveError}</Text>
        </View>
      )}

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

      {selectedPlace && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <View style={styles.liveBadge}>
                <View style={[styles.dot, { backgroundColor: LIVE_PIN }]} />
                <Text style={styles.liveBadgeText}>Live · Google</Text>
              </View>
              <Text style={styles.cardName} numberOfLines={1}>
                {selectedPlace.name}
              </Text>
              <Text style={styles.cardMeta}>
                {selectedPlace.rating !== undefined
                  ? `★ ${selectedPlace.rating.toFixed(1)}${
                      selectedPlace.ratingCount ? ` (${selectedPlace.ratingCount})` : ""
                    }`
                  : "No rating"}
                {selectedPlace.price ? ` · ${selectedPlace.price}` : ""}
                {selectedPlace.openNow !== undefined
                  ? ` · ${selectedPlace.openNow ? "Open now" : "Closed"}`
                  : ""}
              </Text>
            </View>
            <Pressable onPress={() => setSelectedPlace(null)} hitSlop={10}>
              <Ionicons name="close" size={20} color={colors.textFaint} />
            </Pressable>
          </View>
          <PrimaryButton
            title="Directions"
            onPress={() =>
              openDirections(selectedPlace.lat, selectedPlace.lng, selectedPlace.name)
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  liveToggle: {
    position: "absolute",
    top: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  liveToggleOn: { backgroundColor: LIVE_PIN },
  liveToggleText: { fontFamily: fonts.semibold, fontSize: 13, color: LIVE_PIN },
  liveToggleTextOn: { color: colors.surface },
  notice: {
    position: "absolute",
    top: spacing.lg + 44,
    right: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    maxWidth: 220,
    elevation: 4,
  },
  noticeText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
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
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 3 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  liveBadgeText: { fontFamily: fonts.semibold, fontSize: 11, color: LIVE_PIN, letterSpacing: 0.3 },
});
