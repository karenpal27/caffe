/**
 * Add a Review — matches the prototype (design-reference/add-review.png):
 * shop search/picker, "What did you order?", 1–10 rating slider, vibes note.
 * Posts to /reviews (upsert per shop).
 */

import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import ConfettiCannon from "react-native-confetti-cannon";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, photoUri, type Shop } from "../api/client";
import { ChipRow, PrimaryButton } from "../components/ui";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

type ReviewRoute = RouteProp<RootStackParamList, "Review">;

type VisitedWhen = "today" | "yesterday" | "this_week" | "a_while_ago";

/** Chip choices → concrete YYYY-MM-DD, no datepicker dependency needed. */
function visitedDate(when: VisitedWhen): string {
  const d = new Date();
  if (when === "yesterday") d.setDate(d.getDate() - 1);
  if (when === "this_week") d.setDate(d.getDate() - 3);
  if (when === "a_while_ago") d.setDate(d.getDate() - 21);
  return d.toISOString().slice(0, 10);
}

export function ReviewScreen() {
  const route = useRoute<ReviewRoute>();
  const navigation = useNavigation();
  const preselected = route.params?.shop ?? null;

  const [shops, setShops] = useState<Shop[]>([]);
  const [search, setSearch] = useState("");
  const [shop, setShop] = useState<Shop | null>(preselected);
  const [orderText, setOrderText] = useState("");
  const [rating, setRating] = useState(7);
  const [note, setNote] = useState("");
  const [visitedWhen, setVisitedWhen] = useState<VisitedWhen>("today");
  const [photoLocalUri, setPhotoLocalUri] = useState<string | null>(null);
  // Server path of the photo already on the existing review (edit flow).
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If the user already reviewed this shop, prefill so submitting edits it.
  useEffect(() => {
    if (!shop) return;
    let active = true;
    api
      .getMyReviews()
      .then((r) => {
        if (!active) return;
        const mine = r.reviews.find((rev) => rev.shop_id === shop.id);
        if (!mine) return;
        setEditing(true);
        setRating(mine.rating);
        setOrderText(mine.order_text ?? "");
        setNote(mine.note ?? "");
        setExistingPhotoUrl(mine.photo_url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shop]);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      allowsEditing: true,
      aspect: [4, 3],
    });
    const uri = result.assets?.[0]?.uri;
    if (!result.canceled && uri) setPhotoLocalUri(uri);
  };

  useEffect(() => {
    if (!preselected) {
      api
        .getRecommendations()
        .then((r) => setShops(r.recommendations.map((rec) => rec.shop)))
        .catch(() => {});
    }
  }, [preselected]);

  const matches =
    search.length > 0
      ? shops.filter((s) => s.name.toLowerCase().includes(search.toLowerCase())).slice(0, 5)
      : [];

  const submit = async () => {
    if (!shop) return;
    setBusy(true);
    setError(null);
    try {
      // New local pick wins; otherwise keep the photo already on the review.
      let photoUrl: string | undefined = existingPhotoUrl ?? undefined;
      if (photoLocalUri) {
        photoUrl = await api.uploadReviewPhoto(photoLocalUri);
      }
      await api.submitReview({
        shopId: shop.id,
        rating,
        orderText: orderText.trim() || undefined,
        note: note.trim() || undefined,
        visitedAt: visitedDate(visitedWhen),
        ...(photoUrl ? { photoUrl } : {}),
      });
      // Reward moment: success haptic + confetti pop-up.
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCelebrate(true);
      setTimeout(() => {
        setCelebrate(false);
        if (navigation.canGoBack()) navigation.goBack();
      }, 2400);
    } catch {
      setError("Couldn't submit — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.titleRow}>
        {navigation.canGoBack() && (
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={colors.accent} />
          </Pressable>
        )}
        <Text style={styles.title}>{editing ? "Edit your review" : "Add a Review"}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!shop ? (
          <>
            <TextInput
              style={styles.search}
              placeholder="Searching for your coffee shop…"
              placeholderTextColor={colors.textFaint}
              value={search}
              onChangeText={setSearch}
            />
            {matches.map((s) => (
              <Pressable key={s.id} style={styles.result} onPress={() => setShop(s)}>
                <Text style={styles.resultName}>{s.name}</Text>
                <Text style={styles.resultMeta}>
                  ★ {Number(s.rating).toFixed(1)} · {s.price}
                </Text>
              </Pressable>
            ))}
            {search.length > 0 && matches.length === 0 && (
              <Text style={styles.hint}>No matches — Caffe only knows its seeded shops so far.</Text>
            )}
          </>
        ) : (
          <>
            <View style={styles.shopCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.shopName}>{shop.name}</Text>
                <Text style={styles.resultMeta}>
                  ★ {Number(shop.rating).toFixed(1)} · {shop.price}
                </Text>
              </View>
              {!preselected && (
                <Pressable onPress={() => setShop(null)} hitSlop={8}>
                  <Text style={styles.changeLink}>change</Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.heading}>When did you go?</Text>
            <ChipRow
              options={[
                { value: "today", label: "Today" },
                { value: "yesterday", label: "Yesterday" },
                { value: "this_week", label: "This week" },
                { value: "a_while_ago", label: "A while ago" },
              ]}
              selected={[visitedWhen]}
              onToggle={(v) => setVisitedWhen(v)}
            />

            <Text style={styles.heading}>What did you order?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. oat milk latte"
              placeholderTextColor={colors.textFaint}
              value={orderText}
              onChangeText={setOrderText}
            />

            <Text style={styles.heading}>Add a photo</Text>
            {photoLocalUri || existingPhotoUrl ? (
              <View>
                <Image
                  source={{ uri: photoLocalUri ?? photoUri(existingPhotoUrl as string) }}
                  style={styles.photoPreview}
                />
                <Pressable
                  onPress={() => {
                    setPhotoLocalUri(null);
                    setExistingPhotoUrl(null);
                  }}
                  style={styles.photoRemove}
                >
                  <Text style={styles.photoRemoveText}>remove</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable style={styles.photoPicker} onPress={pickPhoto}>
                <Text style={styles.photoPickerIcon}>📷</Text>
                <Text style={styles.photoPickerText}>Add from your library</Text>
              </Pressable>
            )}

            <Text style={styles.heading}>Rating</Text>
            <View style={styles.sliderRow}>
              <Text style={styles.sliderEnd}>1</Text>
              <Slider
                style={{ flex: 1, height: 32 }}
                minimumValue={1}
                maximumValue={10}
                step={1}
                value={rating}
                onValueChange={setRating}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.trackDot}
                thumbTintColor={colors.accent}
              />
              <Text style={styles.sliderEnd}>10</Text>
            </View>
            <Text style={styles.ratingValue}>☕ {rating}/10</Text>

            <Text style={styles.heading}>Vibes?</Text>
            <TextInput
              style={[styles.input, styles.noteInput]}
              placeholder="Add more details here!"
              placeholderTextColor={colors.textFaint}
              value={note}
              onChangeText={setNote}
              multiline
            />

            {error && <Text style={styles.error}>{error}</Text>}
          </>
        )}
      </ScrollView>

      {/* Confetti celebration on successful submit */}
      <Modal visible={celebrate} transparent animationType="fade">
        <View style={styles.celebrateScrim}>
          <ConfettiCannon
            count={90}
            origin={{ x: Dimensions.get("window").width / 2, y: -10 }}
            autoStart
            fadeOut
            fallSpeed={2600}
            colors={[colors.accent, colors.accentSoft, "#ffffff", colors.track]}
          />
          <View style={styles.celebrateCard}>
            <Text style={styles.celebrateEmoji}>☕🎉</Text>
            <Text style={styles.celebrateTitle}>
              {editing ? "Review updated!" : "Review posted!"}
            </Text>
            <Text style={styles.celebrateBody}>
              Thanks — every review makes your recommendations smarter.
            </Text>
          </View>
        </View>
      </Modal>
      {shop && (
        <View style={styles.footer}>
          <PrimaryButton
            title={busy ? "…" : editing ? "Update review" : "Submit"}
            onPress={submit}
            disabled={busy}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  backButton: {
    position: "absolute",
    left: spacing.md,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    zIndex: 2,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  search: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 2,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  result: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  resultName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  resultMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.textFaint, textAlign: "center", marginTop: spacing.sm },
  shopCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  shopName: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  changeLink: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
  heading: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
    marginTop: spacing.md,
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
  noteInput: { minHeight: 88, textAlignVertical: "top" },
  sliderRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sliderEnd: { fontFamily: fonts.medium, fontSize: 13, color: colors.textFaint },
  ratingValue: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.accent,
    textAlign: "center",
  },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
  celebrateScrim: {
    flex: 1,
    backgroundColor: "rgba(49,49,49,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  celebrateCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
  },
  celebrateEmoji: { fontSize: 40 },
  celebrateTitle: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  celebrateBody: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  photoPicker: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.track,
    borderStyle: "dashed",
    alignItems: "center",
    paddingVertical: spacing.lg,
    gap: spacing.xs,
  },
  photoPickerIcon: { fontSize: 26 },
  photoPickerText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  photoPreview: { width: "100%", height: 180, borderRadius: radii.md },
  photoRemove: { alignSelf: "center", padding: spacing.sm },
  photoRemoveText: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.track,
  },
});
