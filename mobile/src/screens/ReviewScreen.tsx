/**
 * Add a Review — matches the prototype (design-reference/add-review.png):
 * shop search/picker, "What did you order?", 1–10 rating slider, vibes note.
 * One review per visit: going back and ordering something different adds
 * another review (POST /reviews); past visits to the shop are listed with an
 * Edit button (PUT /reviews/:id).
 */

import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import ConfettiCannon from "react-native-confetti-cannon";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError, photoUri, type MyReview, type ReviewAmenities, type ReviewItem, type Shop } from "../api/client";
import { ChipRow, PrimaryButton } from "../components/ui";
import { colors, fonts, radii, spacing } from "../theme";
import type { RootStackParamList } from "../navigation";

type ReviewRoute = RouteProp<RootStackParamList, "Review">;

/**
 * "Add a photo" on the review form. On the testing phone the picker opens
 * that phone's photo library, so keep only photos you're happy to show there.
 * Set to false to hide the section (a photo already on a review is kept).
 */
const PHOTO_UPLOADS_ENABLED = true;

const MAX_ITEMS = 6;
const blankItem = (kind: ReviewItem["kind"] = "drink"): ReviewItem => ({ name: "", kind });

/** Single-choice questions in "Describe the space". Tapping a picked chip clears it. */
type SpaceKey = "seatingSpace" | "parking" | "wifi" | "outlets";
const SPACE_QUESTIONS: { key: SpaceKey; label: string; options: { value: string; label: string }[] }[] = [
  {
    key: "seatingSpace",
    label: "Finding a seat",
    options: [
      { value: "plenty", label: "Plenty of seats" },
      { value: "some", label: "Some" },
      { value: "hard_to_find", label: "Hard to find" },
    ],
  },
  {
    key: "parking",
    label: "Parking",
    options: [
      { value: "easy", label: "Easy / lot" },
      { value: "street", label: "Street only" },
      { value: "hard", label: "Hard" },
      { value: "didnt_drive", label: "Didn't drive" },
    ],
  },
  {
    key: "wifi",
    label: "Wifi",
    options: [
      { value: "good", label: "Good" },
      { value: "spotty", label: "Spotty" },
      { value: "none", label: "None" },
      { value: "didnt_use", label: "Didn't use" },
    ],
  },
  {
    key: "outlets",
    label: "Outlets",
    options: [
      { value: "plenty", label: "Plenty" },
      { value: "a_few", label: "A few" },
      { value: "none", label: "None" },
      { value: "didnt_check", label: "Didn't check" },
    ],
  },
];

/** Plain-language reason a photo didn't upload. */
function photoErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "photo_too_large") return "That photo is too big (10 MB max). Try a different one.";
    if (e.code === "unsupported_photo_type" || e.code === "invalid_photo")
      return "That photo's format isn't supported. Try a different photo.";
    if (e.status === 401) return "You've been signed out. Sign in again, then retry.";
    return `Couldn't upload the photo (server said ${e.status} ${e.code}). Try again, or remove the photo.`;
  }
  const why = e instanceof Error ? e.message : String(e);
  return `Couldn't upload the photo (couldn't reach the server: ${why}). Try again, or remove the photo.`;
}

type VisitedWhen = "today" | "yesterday" | "this_week" | "a_while_ago";

/** Chip choices → concrete YYYY-MM-DD, no datepicker dependency needed. */
function visitedDate(when: VisitedWhen): string {
  const d = new Date();
  if (when === "yesterday") d.setDate(d.getDate() - 1);
  if (when === "this_week") d.setDate(d.getDate() - 3);
  if (when === "a_while_ago") d.setDate(d.getDate() - 21);
  return d.toISOString().slice(0, 10);
}

/** Existing visit date → the closest chip, for prefilling an edit. */
function chipFor(visitedAt: string | null): VisitedWhen {
  if (!visitedAt) return "today";
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(new Date()) - day(new Date(visitedAt))) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days <= 7) return "this_week";
  return "a_while_ago";
}

/** "☕ 8/10 · oat latte · Nov 2" for the past-visits list. */
function visitLabel(rev: MyReview): string {
  const when = rev.visited_at ?? rev.created_at ?? rev.updated_at;
  const date = new Date(when).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return [`☕ ${rev.rating}/10`, rev.order_text, date].filter(Boolean).join(" · ");
}

export function ReviewScreen() {
  const route = useRoute<ReviewRoute>();
  const navigation = useNavigation();
  const preselected = route.params?.shop ?? null;
  const initialReviewId = route.params?.reviewId ?? null;

  const [shops, setShops] = useState<Shop[]>([]);
  const [search, setSearch] = useState("");
  const [shop, setShop] = useState<Shop | null>(preselected);
  // What was ordered: one row per item, each optionally rated.
  const [items, setItems] = useState<ReviewItem[]>([blankItem()]);
  const [amenities, setAmenities] = useState<ReviewAmenities>({});
  const [spaceOpen, setSpaceOpen] = useState(false);
  // "I don't really like this place" (wasDisliked = already on the list when opened).
  const [dislike, setDislike] = useState(false);
  const [wasDisliked, setWasDisliked] = useState(false);
  const [photoMime, setPhotoMime] = useState<string | undefined>(undefined);
  const [rating, setRating] = useState(7);
  const [note, setNote] = useState("");
  const [visitedWhen, setVisitedWhen] = useState<VisitedWhen>("today");
  const [photoLocalUri, setPhotoLocalUri] = useState<string | null>(null);
  // Server path of the photo already on the existing review (edit flow).
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  // null = a new review for this visit; otherwise the id of the review being edited.
  const [editingId, setEditingId] = useState<string | null>(initialReviewId);
  const editing = editingId !== null;
  // Your earlier reviews of this shop, newest first.
  const [pastVisits, setPastVisits] = useState<MyReview[]>([]);
  // On edit, keep the saved visit date unless the chip is changed.
  const [visitedTouched, setVisitedTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Keep the "Vibes?" box in view above the keyboard while typing.
  const noteFocused = useRef(false);
  const scrollToNote = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);

  const loadReview = (rev: MyReview) => {
    setEditingId(rev.id);
    setRating(rev.rating);
    setItems(
      rev.items && rev.items.length > 0
        ? rev.items.map((i) => ({ ...i }))
        : [{ name: rev.order_text ?? "", kind: "drink" }],
    );
    const saved = rev.amenities ?? {};
    setAmenities(saved);
    setSpaceOpen(Object.keys(saved).length > 0);
    setNote(rev.note ?? "");
    setVisitedWhen(chipFor(rev.visited_at));
    setVisitedTouched(false);
    setExistingPhotoUrl(rev.photo_url);
    setPhotoLocalUri(null);
  };

  /** Blank form for another visit to the same shop. */
  const startNewVisit = () => {
    setEditingId(null);
    setRating(7);
    setItems([blankItem()]);
    setAmenities({});
    setSpaceOpen(false);
    setNote("");
    setVisitedWhen("today");
    setVisitedTouched(false);
    setExistingPhotoUrl(null);
    setPhotoLocalUri(null);
  };

  // Load your past reviews of this shop; if opened to edit one, prefill it.
  useEffect(() => {
    if (!shop) {
      setPastVisits([]);
      return;
    }
    let active = true;
    api
      .getMyReviews()
      .then((r) => {
        if (!active) return;
        const mine = r.reviews.filter((rev) => rev.shop_id === shop.id);
        setPastVisits(mine);
        const target = initialReviewId ? mine.find((rev) => rev.id === initialReviewId) : undefined;
        if (target) loadReview(target);
      })
      .catch(() => {});
    api
      .getDislikes()
      .then((d) => {
        if (!active) return;
        const marked = d.dislikes.some((x) => x.shop_id === shop.id && x.source === "explicit");
        setDislike(marked);
        setWasDisliked(marked);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, initialReviewId]);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      allowsEditing: true,
      aspect: [4, 3],
      // iPhone photos are often HEIC; ask for a JPEG copy the server can read.
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    const asset = result.assets?.[0];
    if (!result.canceled && asset?.uri) {
      setPhotoLocalUri(asset.uri);
      setPhotoMime(asset.mimeType ?? undefined);
      setError(null);
    }
  };

  useEffect(() => {
    if (!preselected) {
      // The whole catalog, not the feed: people can review any shop they've
      // been to, including ones dismissed or outside their recommendations.
      api
        .listShops()
        .then((r) => setShops(r.shops))
        .catch(() => {});
    }
  }, [preselected]);

  const updateItem = (i: number, patch: Partial<ReviewItem>) =>
    setItems((prev) => prev.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const removeItem = (i: number) => setItems((prev) => prev.filter((_, j) => j !== i));
  // A second row defaults to food ("a drink and a meal").
  const addItem = () =>
    setItems((prev) => (prev.length >= MAX_ITEMS ? prev : [...prev, blankItem(prev.length === 1 ? "food" : "drink")]));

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
        try {
          photoUrl = await api.uploadReviewPhoto(photoLocalUri, photoMime);
        } catch (e) {
          // Keep everything typed; just say what went wrong with the photo.
          setError(photoErrorMessage(e));
          return;
        }
      }
      const cleanItems = items
        .map((i) => ({ ...i, name: i.name.trim() }))
        .filter((i) => i.name.length > 0);
      const cleanAmenities = Object.fromEntries(
        Object.entries(amenities).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)),
      ) as ReviewAmenities;
      const fields = {
        rating,
        note: note.trim() || undefined,
        ...(photoUrl ? { photoUrl } : {}),
        ...(cleanItems.length > 0 ? { items: cleanItems } : {}),
        ...(Object.keys(cleanAmenities).length > 0 ? { amenities: cleanAmenities } : {}),
        ...(dislike ? { dislike: true } : {}),
      };
      if (editingId) {
        // Leaving visitedAt out keeps the saved date (server COALESCE).
        await api.updateReview(editingId, {
          ...fields,
          ...(visitedTouched ? { visitedAt: visitedDate(visitedWhen) } : {}),
        });
      } else {
        await api.submitReview({ shopId: shop.id, ...fields, visitedAt: visitedDate(visitedWhen) });
      }
      // Unticked "I don't really like this place" → back on the table
      // (a rating under 5 still keeps it off, so leave that to the server).
      if (wasDisliked && !dislike && rating >= 5) {
        await api.undislikeShop(shop.id).catch(() => {});
      }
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
        <Text style={styles.title}>
          {editing ? "Edit your review" : pastVisits.length > 0 ? "Add another visit" : "Add a Review"}
        </Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => {
            if (noteFocused.current) scrollToNote();
          }}
        >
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
                <Text style={styles.hint}>No matches — Caffe covers Eagle Rock, Highland Park, Glassell Park and Pasadena so far.</Text>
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
                  <Pressable
                    onPress={() => {
                      startNewVisit();
                      setShop(null);
                    }}
                    hitSlop={8}
                  >
                    <Text style={styles.changeLink}>change</Text>
                  </Pressable>
                )}
              </View>

              {pastVisits.length > 0 && (
                <View style={styles.visits}>
                  <Text style={styles.visitsLabel}>
                    {pastVisits.length === 1 ? "Your earlier review" : `Your ${pastVisits.length} earlier reviews`}
                  </Text>
                  {pastVisits.map((rev) => {
                    const isOpen = rev.id === editingId;
                    return (
                      <View key={rev.id} style={styles.visitRow}>
                        <Text style={styles.visitText} numberOfLines={1}>
                          {visitLabel(rev)}
                        </Text>
                        <Pressable
                          onPress={() => loadReview(rev)}
                          disabled={isOpen}
                          hitSlop={8}
                          style={[styles.visitButton, isOpen && styles.visitButtonOn]}
                        >
                          <Text style={[styles.visitButtonText, isOpen && styles.visitButtonTextOn]}>
                            {isOpen ? "Editing" : "Edit"}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                  {editing ? (
                    <Pressable onPress={startNewVisit} hitSlop={8} style={styles.addVisit}>
                      <Ionicons name="add-circle-outline" size={18} color={colors.accent} />
                      <Text style={styles.addVisitText}>Add another review instead</Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.visitsHint}>
                      This adds a new review for this visit. Tap Edit to change an earlier one.
                    </Text>
                  )}
                </View>
              )}

              <Text style={styles.heading}>When did you go?</Text>
              <ChipRow
                options={[
                  { value: "today", label: "Today" },
                  { value: "yesterday", label: "Yesterday" },
                  { value: "this_week", label: "This week" },
                  { value: "a_while_ago", label: "A while ago" },
                ]}
                selected={[visitedWhen]}
                onToggle={(v) => {
                  setVisitedWhen(v);
                  setVisitedTouched(true);
                }}
              />

              <Text style={styles.heading}>What did you order?</Text>
              {items.map((it, i) => (
                <View key={i} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <TextInput
                      style={[styles.input, styles.itemInput]}
                      placeholder={it.kind === "food" ? "e.g. avocado toast" : "e.g. oat milk latte"}
                      placeholderTextColor={colors.textFaint}
                      value={it.name}
                      maxLength={80}
                      onChangeText={(t) => updateItem(i, { name: t })}
                    />
                    {items.length > 1 && (
                      <Pressable onPress={() => removeItem(i)} hitSlop={8} accessibilityLabel="Remove item">
                        <Ionicons name="close-circle" size={22} color={colors.textFaint} />
                      </Pressable>
                    )}
                  </View>
                  <View style={styles.itemBottom}>
                    <ChipRow
                      options={[
                        { value: "drink", label: "Drink" },
                        { value: "food", label: "Food" },
                      ]}
                      selected={[it.kind]}
                      onToggle={(k) => updateItem(i, { kind: k })}
                    />
                    {it.rating === undefined ? (
                      <Pressable onPress={() => updateItem(i, { rating: 7 })} hitSlop={8}>
                        <Text style={styles.rateLink}>Rate this item</Text>
                      </Pressable>
                    ) : (
                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() => updateItem(i, { rating: Math.max(1, (it.rating ?? 7) - 1) })}
                          hitSlop={6}
                          accessibilityLabel="Lower item rating"
                        >
                          <Ionicons name="remove-circle-outline" size={22} color={colors.accent} />
                        </Pressable>
                        <Text style={styles.stepperValue}>☕ {it.rating}/10</Text>
                        <Pressable
                          onPress={() => updateItem(i, { rating: Math.min(10, (it.rating ?? 7) + 1) })}
                          hitSlop={6}
                          accessibilityLabel="Raise item rating"
                        >
                          <Ionicons name="add-circle-outline" size={22} color={colors.accent} />
                        </Pressable>
                        <Pressable onPress={() => updateItem(i, { rating: undefined })} hitSlop={6}>
                          <Text style={styles.clearLink}>clear</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              ))}
              {items.length < MAX_ITEMS && (
                <Pressable onPress={addItem} hitSlop={6} style={styles.addItem}>
                  <Ionicons name="add-circle-outline" size={18} color={colors.accent} />
                  <Text style={styles.addItemText}>Add another item</Text>
                </Pressable>
              )}
              <Text style={styles.subtle}>
                Had a drink and something to eat? Add each one and rate it on its own (optional).
              </Text>

              {PHOTO_UPLOADS_ENABLED && <Text style={styles.heading}>Add a photo</Text>}
              {!PHOTO_UPLOADS_ENABLED ? null : photoLocalUri || existingPhotoUrl ? (
                <View>
                  <Image
                    source={{ uri: photoLocalUri ?? photoUri(existingPhotoUrl as string) }}
                    style={styles.photoPreview}
                  />
                  <Pressable
                    onPress={() => {
                      setPhotoLocalUri(null);
                      setPhotoMime(undefined);
                      setExistingPhotoUrl(null);
                      setError(null);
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

              <Text style={styles.heading}>Overall rating</Text>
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

              <Pressable onPress={() => setSpaceOpen((o) => !o)} style={styles.spaceToggle} hitSlop={6}>
                <Text style={styles.spaceTitle}>Describe the space</Text>
                <Text style={styles.optionalTag}>optional</Text>
                <View style={{ flex: 1 }} />
                <Ionicons name={spaceOpen ? "chevron-up" : "chevron-down"} size={20} color={colors.textMuted} />
              </Pressable>
              {spaceOpen && (
                <View style={styles.spaceBlock}>
                  <Text style={styles.subheading}>Seating</Text>
                  <ChipRow
                    options={[
                      { value: "indoor", label: "Indoor" },
                      { value: "outdoor", label: "Outdoor" },
                    ]}
                    selected={amenities.seating ?? []}
                    onToggle={(v) =>
                      setAmenities((a) => {
                        const cur = a.seating ?? [];
                        return { ...a, seating: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
                      })
                    }
                  />
                  {SPACE_QUESTIONS.map((q) => {
                    const current = amenities[q.key];
                    return (
                      <View key={q.key} style={{ gap: spacing.xs }}>
                        {q.key !== "seatingSpace" && <Text style={styles.subheading}>{q.label}</Text>}
                        <ChipRow
                          options={q.options}
                          selected={current ? [current] : []}
                          onToggle={(v) =>
                            setAmenities((a) => ({ ...a, [q.key]: a[q.key] === v ? undefined : v }) as ReviewAmenities)
                          }
                        />
                      </View>
                    );
                  })}
                </View>
              )}

              <Text style={styles.heading}>Vibes?</Text>
              <TextInput
                style={[styles.input, styles.noteInput]}
                placeholder="Add more details here!"
                placeholderTextColor={colors.textFaint}
                value={note}
                onChangeText={setNote}
                multiline
                onFocus={() => {
                  noteFocused.current = true;
                  scrollToNote();
                }}
                onBlur={() => {
                  noteFocused.current = false;
                }}
              />

              <Pressable
                onPress={() => setDislike((d) => !d)}
                style={styles.dislikeRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: dislike }}
              >
                <Ionicons
                  name={dislike ? "checkbox" : "square-outline"}
                  size={22}
                  color={dislike ? colors.accent : colors.textFaint}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.dislikeLabel}>I don't really like this place</Text>
                  <Text style={styles.subtle}>
                    {rating < 5
                      ? "A rating under 5 already keeps it out of your recommendations."
                      : "We won't recommend it again. You can undo this in Settings."}
                  </Text>
                </View>
              </Pressable>

              {error && <Text style={styles.error}>{error}</Text>}
            </>
          )}
        </ScrollView>
        {shop && (
          <View style={styles.footer}>
            <PrimaryButton
              title={busy ? "…" : editing ? "Save changes" : pastVisits.length > 0 ? "Add review" : "Submit"}
              onPress={submit}
              disabled={busy}
            />
          </View>
        )}
      </KeyboardAvoidingView>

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
  itemCard: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.sm, gap: spacing.sm },
  itemTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  itemInput: { flex: 1, backgroundColor: colors.background },
  itemBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.sm },
  rateLink: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
  stepper: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  stepperValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, minWidth: 64, textAlign: "center" },
  clearLink: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint, marginLeft: spacing.xs },
  addItem: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 2 },
  addItemText: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
  subtle: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  spaceToggle: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  spaceTitle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
  optionalTag: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint },
  spaceBlock: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  subheading: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textSecondary, marginTop: spacing.xs },
  dislikeRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, marginTop: spacing.md, paddingVertical: spacing.xs },
  dislikeLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  visits: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  visitsLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  visitRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  visitText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.text },
  visitButton: { borderWidth: 1, borderColor: colors.accent, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: 4 },
  visitButtonOn: { backgroundColor: colors.accent },
  visitButtonText: { fontFamily: fonts.medium, fontSize: 13, color: colors.accent },
  visitButtonTextOn: { color: "#ffffff" },
  addVisit: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  addVisitText: { fontFamily: fonts.medium, fontSize: 14, color: colors.accent },
  visitsHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textFaint },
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
