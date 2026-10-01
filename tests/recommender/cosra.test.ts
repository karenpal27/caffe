import { describe, expect, it } from "vitest";
import {
  buildCosra,
  cosra,
  diffuse,
  tecosra,
  trustPool,
  type Selection,
  type TrustEdge,
} from "../../server/src/recommender/cosra";

/**
 * A four-user, four-item graph small enough to verify by hand. Every expected
 * number below is derived from S_αβ = 1/sqrt(k_α·k_β) · Σ_i (a_iα·a_iβ / k_i),
 * not from a previous run of this code — otherwise the tests would only prove
 * the implementation is consistent with itself.
 *
 *   u1: A B        item degrees: A=1  B=2  C=2  D=2
 *   u2: B C        user degrees: u1=2 u2=2 u3=2 u4=1
 *   u3: C D
 *   u4: D
 *
 * The paper's own Figure 1 walks through a worked example, but it is a raster
 * image with no numbers in the text, so these fixtures are derived from the
 * equations instead.
 */
const SELECTIONS: Selection[] = [
  { userId: "u1", itemId: "A" },
  { userId: "u1", itemId: "B" },
  { userId: "u2", itemId: "B" },
  { userId: "u2", itemId: "C" },
  { userId: "u3", itemId: "C" },
  { userId: "u3", itemId: "D" },
  { userId: "u4", itemId: "D" },
];

/** u1 trusts u4, who is a D-lover. Nobody else trusts anybody. */
const TRUST: TrustEdge[] = [{ from: "u1", to: "u4" }];

const S_AB = 0.5 / Math.SQRT2; // (1/2) / sqrt(1·2) ≈ 0.3535534

describe("CosRA similarity", () => {
  const model = buildCosra(SELECTIONS);

  it("counts degrees off the bipartite graph", () => {
    expect(model.itemDegree("A")).toBe(1);
    expect(model.itemDegree("B")).toBe(2);
    expect(model.userDegree("u1")).toBe(2);
    expect(model.userDegree("u4")).toBe(1);
    expect(model.items).toHaveLength(4);
  });

  it("matches hand-computed values for co-selected pairs", () => {
    expect(model.similarity("A", "B")).toBeCloseTo(S_AB, 10); // u1 only, k=2
    expect(model.similarity("B", "C")).toBeCloseTo(0.25, 10); // u2 only, k=2
    expect(model.similarity("C", "D")).toBeCloseTo(0.25, 10); // u3 only, k=2
  });

  it("is zero when two items share no user", () => {
    expect(model.similarity("A", "C")).toBe(0);
    expect(model.similarity("A", "D")).toBe(0);
    expect(model.similarity("B", "D")).toBe(0);
  });

  it("is symmetric", () => {
    for (const [x, y] of [
      ["A", "B"],
      ["B", "C"],
      ["C", "D"],
      ["A", "D"],
    ] as const) {
      expect(model.similarity(x, y)).toBeCloseTo(model.similarity(y, x), 12);
    }
  });

  it("gives self-similarity by the formula, not a forced 1", () => {
    expect(model.similarity("A", "A")).toBeCloseTo(0.5, 10); // (1/2)/sqrt(1·1)
    expect(model.similarity("D", "D")).toBeCloseTo(0.75, 10); // (1/2 + 1/1)/2
  });

  it("treats a repeated selection as one edge (the matrix is binary)", () => {
    const dupes = buildCosra([...SELECTIONS, { userId: "u4", itemId: "D" }]);
    expect(dupes.itemDegree("D")).toBe(2);
    expect(dupes.similarity("C", "D")).toBeCloseTo(0.25, 10);
  });

  it("returns 0 for items that are not in the graph", () => {
    expect(model.similarity("A", "nope")).toBe(0);
  });
});

describe("diffusion (Eq. 3)", () => {
  const model = buildCosra(SELECTIONS);

  it("spreads a user's own selections by similarity", () => {
    const f = diffuse(model, "u1"); // u1 holds A and B
    expect(f.get("C")).toBeCloseTo(0.25, 10); // S_AC + S_BC = 0 + 0.25
    expect(f.get("D")).toBeCloseTo(0, 10); // S_AD + S_BD = 0
    expect(f.get("A")).toBeCloseTo(0.5 + S_AB, 10); // S_AA + S_BA
  });

  it("is all zeros for a user with no selections", () => {
    const f = diffuse(model, "newcomer");
    expect([...f.values()].every((v) => v === 0)).toBe(true);
  });
});

describe("trust pool (Eq. 4)", () => {
  const model = buildCosra(SELECTIONS);

  it("is the diffused resource of the single trusted user", () => {
    const pool = trustPool(model, "u1", TRUST); // u1 trusts u4, who holds D
    expect(pool.get("D")).toBeCloseTo(0.75, 10); // S_DD
    expect(pool.get("C")).toBeCloseTo(0.25, 10); // S_DC
    expect(pool.get("A")).toBeCloseTo(0, 10);
  });

  it("averages over the trusted set rather than summing it", () => {
    const pool = trustPool(model, "u1", [
      { from: "u1", to: "u4" },
      { from: "u1", to: "u3" },
    ]);
    // u3 diffuses D to S_CD + S_DD = 0.25 + 0.75 = 1.0; u4 gives 0.75.
    expect(pool.get("D")).toBeCloseTo((1.0 + 0.75) / 2, 10);
  });

  it("is empty when the user trusts nobody", () => {
    expect(trustPool(model, "u2", TRUST).size).toBe(0);
  });

  it("counts a duplicated trust edge once", () => {
    const pool = trustPool(model, "u1", [...TRUST, { from: "u1", to: "u4" }]);
    expect(pool.get("D")).toBeCloseTo(0.75, 10);
  });
});

describe("TECosRA ranking (Eq. 5)", () => {
  it("excludes items the user already has", () => {
    const ranked = tecosra({ selections: SELECTIONS, userId: "u1", lambda: 0 });
    expect(ranked.map((r) => r.itemId)).not.toContain("A");
    expect(ranked.map((r) => r.itemId)).not.toContain("B");
  });

  it("at lambda 0 is exactly plain CosRA", () => {
    const withTrust = tecosra({
      selections: SELECTIONS,
      trust: TRUST,
      userId: "u1",
      lambda: 0,
    });
    expect(withTrust).toEqual(cosra(SELECTIONS, "u1"));
    expect(withTrust.map((r) => r.itemId)).toEqual(["C", "D"]);
    expect(withTrust[0]?.score).toBeCloseTo(0.25, 10);
    expect(withTrust[1]?.score).toBeCloseTo(0, 10);
  });

  it("lets trust flip the ranking at lambda 1", () => {
    const ranked = tecosra({
      selections: SELECTIONS,
      trust: TRUST,
      userId: "u1",
      lambda: 1,
    });
    // C: 0.25 + 1·0.25 = 0.5   D: 0 + 1·0.75 = 0.75
    expect(ranked.map((r) => r.itemId)).toEqual(["D", "C"]);
    expect(ranked[0]?.score).toBeCloseTo(0.75, 10);
    expect(ranked[1]?.score).toBeCloseTo(0.5, 10);
  });

  it("crosses over at the lambda the algebra predicts", () => {
    // 0.25 + 0.25λ = 0.75λ  ⇒  λ = 0.5
    const below = tecosra({ selections: SELECTIONS, trust: TRUST, userId: "u1", lambda: 0.4 });
    const above = tecosra({ selections: SELECTIONS, trust: TRUST, userId: "u1", lambda: 0.6 });
    expect(below[0]?.itemId).toBe("C");
    expect(above[0]?.itemId).toBe("D");
  });

  it("ignores lambda entirely when the user trusts nobody", () => {
    for (const lambda of [0, 0.5, 1]) {
      const ranked = tecosra({ selections: SELECTIONS, trust: TRUST, userId: "u2", lambda });
      expect(ranked).toEqual(cosra(SELECTIONS, "u2"));
    }
  });

  it("serves a cold-start user entirely from their trusted users", () => {
    const selections = [...SELECTIONS];
    const ranked = tecosra({
      selections,
      trust: [{ from: "cold", to: "u3" }],
      userId: "cold",
      lambda: 1,
    });
    // u3 holds C and D: D = S_CD + S_DD = 1.0, C = S_CC + S_DC = 0.75, B = 0.25.
    expect(ranked.map((r) => r.itemId)).toEqual(["D", "C", "B", "A"]);
    expect(ranked[0]?.score).toBeCloseTo(1.0, 10);
  });

  it("gives a cold-start user nothing at all without trust", () => {
    const ranked = tecosra({ selections: SELECTIONS, userId: "cold", lambda: 1 });
    expect(ranked.every((r) => r.score === 0)).toBe(true);
  });

  it("keeps a cold-start user's ORDER fixed as lambda scales", () => {
    const order = (lambda: number): string[] =>
      tecosra({
        selections: SELECTIONS,
        trust: [{ from: "cold", to: "u3" }],
        userId: "cold",
        lambda,
      }).map((r) => r.itemId);
    expect(order(0.1)).toEqual(order(1));
  });

  it("honours the list length cap", () => {
    const ranked = tecosra({
      selections: SELECTIONS,
      trust: [{ from: "cold", to: "u3" }],
      userId: "cold",
      lambda: 1,
      limit: 2,
    });
    expect(ranked.map((r) => r.itemId)).toEqual(["D", "C"]);
  });

  it("breaks ties on itemId so runs are reproducible", () => {
    const ranked = tecosra({ selections: SELECTIONS, trust: TRUST, userId: "u1", lambda: 0.5 });
    expect(ranked[0]?.score).toBeCloseTo(ranked[1]?.score ?? NaN, 10);
    expect(ranked.map((r) => r.itemId)).toEqual(["C", "D"]);
  });

  it("rejects a negative lambda", () => {
    expect(() => tecosra({ selections: SELECTIONS, userId: "u1", lambda: -1 })).toThrow(
      /lambda/,
    );
  });

  it("returns nothing for an empty graph", () => {
    expect(tecosra({ selections: [], userId: "u1", lambda: 0.5 })).toEqual([]);
  });
});
