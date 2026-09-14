/**
 * Browse by neighborhood — every shop in the catalog grouped by its
 * designated neighborhood (Eagle Rock, Highland Park, Silver Lake, Los Feliz,
 * Pasadena, Downtown LA; Capitol Hill, Fremont, Downtown Seattle). Unlike the
 * Discover feed, this is NOT distance-gated or ranked — it's the complete set,
 * so testers can always see every shop we cover. Public data → works for
 * guests too.
 */

import { useEffect, useState } from "react";
import { ActivityIndicator, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, type NeighborhoodGroup, type Shop } from "../api/client";
import { colors, fonts, radii, spacing } from "../theme";

interface Section {
  title: string;
  city: string;
  data: Shop[];
}

export function NeighborhoodsScreen() {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getNeighborhoods()
      .then((r) =>
        setSections(
          r.neighborhoods.map((g: NeighborhoodGroup) => ({
            title: g.neighborhood,
            city: g.city,
            data: g.shops,
          })),
        ),
      )
      .catch(() => setError("Couldn't load neighborhoods."));
  }, []);

  if (sections === null) {
    return (
      <View style={styles.center}>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={colors.accent} />}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      <SectionList
        sections={sections}
        keyExtractor={(shop) => shop.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionMeta}>
              {section.city} · {section.data.length} shop{section.data.length === 1 ? "" : "s"}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                ★ {Number(item.rating).toFixed(1)} ({item.rating_count}) · {item.price}
              </Text>
              <View style={styles.attrRow}>
                {item.attrs.slice(0, 3).map((attr) => (
                  <View key={attr} style={styles.attrChip}>
                    <Text style={styles.attrText}>{attr.replaceAll("_", " ")}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { fontFamily: fonts.medium, fontSize: 14, color: colors.danger },
  list: { padding: spacing.lg, gap: spacing.sm },
  sectionHeader: { marginTop: spacing.lg, marginBottom: spacing.sm },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 20, color: colors.text },
  sectionMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  name: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  attrRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.sm },
  attrChip: {
    backgroundColor: colors.panel,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  attrText: { fontFamily: fonts.medium, fontSize: 11, color: colors.accentPressed },
});
