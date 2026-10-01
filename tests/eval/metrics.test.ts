import { describe, expect, it } from "vitest";
import {
  catalogCoverage,
  hitRateAtK,
  intraListDiversity,
  ndcgAtK,
  precisionAtK,
  recallAtK,
} from "../../server/src/eval/metrics";

const ranked = ["a", "b", "c", "d"];

describe("ranking metrics (hand-computed)", () => {
  it("precision@k divides by k, even when the list is shorter", () => {
    expect(precisionAtK(ranked, new Set(["a", "c"]), 2)).toBe(0.5);
    expect(precisionAtK(["a"], new Set(["a"]), 5)).toBe(0.2);
  });

  it("recall@k divides by the number of relevant shops", () => {
    expect(recallAtK(ranked, new Set(["a", "c", "z"]), 3)).toBeCloseTo(2 / 3);
  });

  it("hit rate is 1 if anything relevant is in the top k", () => {
    expect(hitRateAtK(ranked, new Set(["d"]), 3)).toBe(0);
    expect(hitRateAtK(ranked, new Set(["d"]), 4)).toBe(1);
  });

  it("NDCG rewards rank position: 1.0 at rank 1, 1/log2(3) at rank 2", () => {
    expect(ndcgAtK(ranked, new Set(["a"]), 10)).toBe(1);
    expect(ndcgAtK(ranked, new Set(["b"]), 10)).toBeCloseTo(1 / Math.log2(3)); // 0.6309
    expect(ndcgAtK(ranked, new Set(["z"]), 10)).toBe(0);
  });

  it("NDCG with two relevant shops normalizes by the ideal list", () => {
    // relevant at ranks 1 and 3: (1 + 1/2) / (1 + 1/log2 3)
    expect(ndcgAtK(ranked, new Set(["a", "c"]), 3)).toBeCloseTo(1.5 / (1 + 1 / Math.log2(3)));
  });

  it("coverage counts distinct shops across everyone's top k", () => {
    expect(catalogCoverage([["a", "b"], ["a", "c"]], 10, 2)).toBeCloseTo(0.3);
  });

  it("diversity is 0 for identical tags and 1 for disjoint tags", () => {
    const same = new Map([["a", ["x"]], ["b", ["x"]]]);
    const disjoint = new Map([["a", ["x"]], ["b", ["y"]]]);
    expect(intraListDiversity(["a", "b"], same, 2)).toBe(0);
    expect(intraListDiversity(["a", "b"], disjoint, 2)).toBe(1);
    expect(intraListDiversity(["a"], disjoint, 2)).toBe(0);
  });

  it("rejects a non-positive k", () => {
    expect(() => precisionAtK(ranked, new Set(), 0)).toThrow();
  });
});
