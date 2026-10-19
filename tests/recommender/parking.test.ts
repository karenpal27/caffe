import { describe, expect, it } from "vitest";
import { contentSimilarity } from "../../server/src/recommender/contentBased";
import { applyOneTime } from "../../server/src/recommender/prefs";
import type { ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

const base: UserPrefs = {
  brewPref: "espresso", primaryUse: "focus_work", priceTolerance: "$$", maxDistanceMi: 15,
  dietary: [], needsWifiOutlets: false, transport: "walk",
};
const shop = (id: string, attrs: string[]): ShopFeatures =>
  ({ id, name: id, lat: 0, lng: 0, rating: 4.5, ratingCount: 50, price: "$$", attrs });

describe("parking question", () => {
  const lot = shop("lot", ["parking_lot"]);
  const none = shop("none", []);

  it("yes > sometimes > no for a shop with a lot", () => {
    const yes = contentSimilarity({ ...base, parkingNeed: "yes" }, lot);
    const sometimes = contentSimilarity({ ...base, parkingNeed: "sometimes" }, lot);
    const no = contentSimilarity({ ...base, parkingNeed: "no" }, lot);
    expect(yes).toBeGreaterThan(sometimes);
    expect(sometimes).toBeGreaterThan(no);
  });

  it("an explicit 'no' wins over transport = drive", () => {
    const p = { ...base, transport: "drive" as const, parkingNeed: "no" as const };
    expect(contentSimilarity(p, lot)).toBeLessThanOrEqual(contentSimilarity(p, none));
  });

  it("Recommend me 'not driving' turns parking off for that trip only", () => {
    const saved = { ...base, parkingNeed: "yes" as const };
    expect(applyOneTime(saved, { driving: false }).parkingNeed).toBe("no");
    expect(saved.parkingNeed).toBe("yes");
  });
});
