import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogAttrs, catalogToShops, parseCsv, uniqueNames, type CatalogRow } from "../../server/src/seeds/catalog";
import { prefsToVector } from "../../server/src/recommender/contentBased";
import type { BrewPref, UserPrefs } from "../../server/src/recommender/types";

// TEST rows — not real businesses.
const row = (over: Partial<CatalogRow> = {}): CatalogRow => ({
  shop_id: "p1", name: "TEST Cafe", brand: "test", neighborhood: "Eagle Rock", lat: "34.13", lng: "-118.21",
  category: "specialty_coffee", tier: "core", needs_check: "no", rating: "4.6", rating_count: "120",
  price_level: "2", offering: "coffee_plus_pastries", wifi: "yes", outdoor_seating: "unknown",
  pet_friendly: "unknown", parking_types: "free_street|paid_lot", latest_close: "19:30",
  noise_level: "low", seating_capacity: "high", vibe_tags: "cozy|study_friendly", drink_tags: "espresso|matcha",
  serves_tea: "unknown", roasts_in_house: "no", ...over,
});

/** Every attr any onboarding answer can ask for, i.e. the recommender's vocabulary. */
function vocabulary(): Set<string> {
  const vocab = new Set<string>(["price_$", "price_$$", "price_$$$"]);
  const brews: BrewPref[] = ["espresso", "pour_over_filter", "milk_based", "matcha", "tea", "non_caffeinated", "matcha_tea", "cold_brew"];
  const base: UserPrefs = { brewPref: "espresso", primaryUse: "focus_work", priceTolerance: "$$$", maxDistanceMi: 15, dietary: ["oat"], needsWifiOutlets: true };
  const variants: UserPrefs[] = [];
  for (const brewPref of brews) for (const primaryUse of ["focus_work", "social", "quick_grab"] as const)
    variants.push({ ...base, brewPref, primaryUse });
  for (const noisePref of ["quiet", "some_buzz", "lively"] as const) variants.push({ ...base, noisePref });
  for (const foodPref of ["pastries", "meal"] as const) variants.push({ ...base, foodPref });
  for (const sweetness of ["not_sweet", "a_little", "sweet"] as const) variants.push({ ...base, sweetness });
  variants.push({ ...base, transport: "drive" }, { ...base, workNeed: "wifi_outlets" });
  for (const p of variants) for (const k of prefsToVector(p).keys()) vocab.add(k);
  return vocab;
}

describe("catalogAttrs", () => {
  it("maps noise, parking, food and drinks to recommender tags", () => {
    const a = catalogAttrs(row());
    expect(a).toEqual(expect.arrayContaining(["noise_quiet", "parking_lot", "parking_street", "pastries",
      "espresso_focus", "matcha", "wifi", "work_friendly", "cozy", "spacious", "open_late", "specialty"]));
    expect(a).not.toContain("full_menu");
  });

  it("never emits a tag for unknown", () => {
    const a = catalogAttrs(row({ noise_level: "unknown", wifi: "unknown", parking_types: "unknown",
      seating_capacity: "unknown", latest_close: "unknown", vibe_tags: "", drink_tags: "", offering: "unknown" }));
    expect(a.filter((t) => /noise|wifi|parking|spacious|tiny|open_late|food|pastries/.test(t))).toEqual([]);
  });

  it("uses only tags the recommender knows", () => {
    const known = vocabulary();
    // Tags that describe a shop but no onboarding answer asks for (still shown in reasons).
    const descriptiveOnly = new Set(["roaster", "cold_brew", "outdoor_seating", "patio", "open_late", "no_seating", "tiny"]);
    const csv = readFileSync(resolve(__dirname, "../../data/shops/clean/shops_model_all.csv"), "utf8");
    for (const shop of catalogToShops(parseCsv(csv) as unknown as CatalogRow[])) {
      for (const t of shop.attrs) expect(known.has(t) || descriptiveOnly.has(t), `${shop.name}: ${t}`).toBe(true);
    }
  });
});

describe("catalogToShops", () => {
  it("gives a unique name to a brand listed in two neighborhoods", () => {
    const names = uniqueNames([row({ shop_id: "a", name: "TEST Brand" }), row({ shop_id: "b", name: "TEST Brand", neighborhood: "Pasadena" }), row({ shop_id: "c" })]);
    expect([...names.values()]).toEqual(["TEST Brand (Eagle Rock)", "TEST Brand (Pasadena)", "TEST Cafe"]);
  });

  it("fills NOT NULL columns without guessing a rating", () => {
    const [s] = catalogToShops([row({ price_level: "unknown", rating: "", rating_count: "" })]);
    expect(s).toMatchObject({ price: "$$", rating: 0, ratingCount: 0, city: "Los Angeles", tier: "core" });
    expect(catalogToShops([row({ neighborhood: "Pasadena" })])[0]?.city).toBe("Pasadena");
  });
});

describe("parseCsv", () => {
  it("handles quoted commas, quotes and newlines", () => {
    expect(parseCsv('a,b\n"x, y","say ""hi""\nthere"\n')).toEqual([{ a: "x, y", b: 'say "hi"\nthere' }]);
  });

  it("reads the real catalog", () => {
    const csv = readFileSync(resolve(__dirname, "../../data/shops/clean/shops_model_all.csv"), "utf8");
    const shops = catalogToShops(parseCsv(csv) as unknown as CatalogRow[]);
    expect(shops.length).toBeGreaterThan(100);
    expect(new Set(shops.map((s) => s.name)).size).toBe(shops.length);
    expect(shops.every((s) => Number.isFinite(s.lat) && s.lat > 33 && s.lat < 35)).toBe(true);
  });
});
