/**
 * The optional parts of a review — what was ordered (each item with its own
 * rating) and notes on seating, parking, wifi and outlets — shown the same
 * way on the feed, the shop page and your profile.
 */

import { StyleSheet, Text, View } from "react-native";
import type { ReviewAmenities, ReviewItem } from "../api/client";
import { colors, fonts, spacing } from "../theme";

const WORDS: Record<string, string> = {
  plenty: "plenty",
  easy: "easy",
  street: "street only",
  hard: "hard",
  didnt_drive: "didn't drive",
  good: "good",
  spotty: "spotty",
  none: "none",
  didnt_use: "didn't use",
  a_few: "a few",
  didnt_check: "didn't check",
};

const SEAT_SPACE: Record<NonNullable<ReviewAmenities["seatingSpace"]>, string> = {
  plenty: "plenty of seats",
  some: "some seats",
  hard_to_find: "hard to get a seat",
};

/** "Seating: indoor + outdoor, plenty of seats · Parking: street only · …" or null. */
export function amenitiesLine(a: ReviewAmenities | null | undefined): string | null {
  if (!a) return null;
  const parts: string[] = [];
  const seats = [
    a.seating && a.seating.length > 0 ? a.seating.join(" + ") : null,
    a.seatingSpace ? SEAT_SPACE[a.seatingSpace] : null,
  ].filter(Boolean);
  if (seats.length > 0) parts.push(`Seating: ${seats.join(", ")}`);
  if (a.parking) parts.push(`Parking: ${WORDS[a.parking]}`);
  if (a.wifi) parts.push(`Wifi: ${WORDS[a.wifi]}`);
  if (a.outlets) parts.push(`Outlets: ${WORDS[a.outlets]}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function ReviewExtras({
  items,
  orderText,
  amenities,
}: {
  items?: ReviewItem[] | null;
  orderText?: string | null;
  amenities?: ReviewAmenities | null;
}) {
  const line = amenitiesLine(amenities);
  const hasItems = items && items.length > 0;
  if (!hasItems && !orderText && !line) return null;
  return (
    <View style={styles.wrap}>
      {hasItems ? (
        items.map((it, i) => (
          <Text key={i} style={styles.item}>
            {it.kind === "food" ? "🍽" : "☕"} {it.name}
            {it.rating !== undefined && it.rating !== null ? (
              <Text style={styles.itemRating}>  {it.rating}/10</Text>
            ) : null}
          </Text>
        ))
      ) : orderText ? (
        <Text style={styles.item}>Ordered: {orderText}</Text>
      ) : null}
      {line && <Text style={styles.space}>{line}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2, marginTop: spacing.xs },
  item: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  itemRating: { fontFamily: fonts.semibold, fontSize: 13, color: colors.accent },
  space: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
});
