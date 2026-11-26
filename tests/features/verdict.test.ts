import { describe, expect, it } from "vitest";
import { dataReadiness, judge, relativeChangePct, type JudgeInput } from "../../server/src/features/verdict";

const r = (value: number | null, n = 100) => ({ value, n });

const base: JudgeInput = {
  launched: true,
  windowComplete: true,
  primary: { before: r(20), after: r(24), higherIsBetter: true },
  targetChangePct: 10,
  guardrailTolerancePct: 5,
  minN: 30,
};

describe("relativeChangePct", () => {
  it("is relative to the baseline", () => {
    expect(relativeChangePct(20, 24)).toBeCloseTo(20);
    expect(relativeChangePct(20, 15)).toBeCloseTo(-25);
  });
  it("has no answer without a baseline", () => {
    expect(relativeChangePct(null, 5)).toBeNull();
    expect(relativeChangePct(0, 5)).toBeNull();
    expect(relativeChangePct(0, 0)).toBe(0);
  });
});

describe("judge", () => {
  it("is planned until there's a launch date", () => {
    expect(judge({ ...base, launched: false }).verdict).toBe("planned");
  });
  it("keeps collecting while the after-window is open, even with a big early gain", () => {
    expect(judge({ ...base, windowComplete: false }).verdict).toBe("collecting");
  });
  it("meets the target when the gain clears it", () => {
    const j = judge(base);
    expect(j.verdict).toBe("met");
    expect(j.primaryGainPct).toBeCloseTo(20);
  });
  it("misses the target when the gain is too small", () => {
    expect(judge({ ...base, primary: { ...base.primary, after: r(21) } }).verdict).toBe("not_met");
  });
  it("counts a drop as a gain when lower is better", () => {
    const j = judge({ ...base, primary: { before: r(20), after: r(15), higherIsBetter: false } });
    expect(j.primaryGainPct).toBeCloseTo(25);
    expect(j.verdict).toBe("met");
  });
  it("refuses to judge on too few events", () => {
    expect(judge({ ...base, primary: { ...base.primary, after: r(24, 12) } }).verdict).toBe("too_little_data");
  });
  it("flags a broken guardrail even when the primary metric improved", () => {
    const j = judge({ ...base, guardrail: { before: r(10), after: r(12), higherIsBetter: false } });
    expect(j.guardrailGainPct).toBeCloseTo(-20);
    expect(j.verdict).toBe("guardrail_broken");
  });
  it("tolerates a small guardrail slip", () => {
    expect(judge({ ...base, guardrail: { before: r(10), after: r(10.3), higherIsBetter: false } }).verdict).toBe("met");
  });
});

describe("dataReadiness", () => {
  it("is cold start with few users, however engaged", () => {
    expect(dataReadiness({ users: 20, shops: 115, usersWithHistory: 20, userShopPairs: 300 }).stage).toBe("cold_start");
  });
  it("is cold start when most users are new", () => {
    expect(dataReadiness({ users: 500, shops: 115, usersWithHistory: 50, userShopPairs: 900 }).stage).toBe("cold_start");
  });
  it("warms up in between", () => {
    expect(dataReadiness({ users: 120, shops: 115, usersWithHistory: 60, userShopPairs: 900 }).stage).toBe("warming");
  });
  it("is established with many users who have history", () => {
    const x = dataReadiness({ users: 400, shops: 115, usersWithHistory: 250, userShopPairs: 4600 });
    expect(x.stage).toBe("established");
    expect(x.historyShare).toBeCloseTo(0.625);
    expect(x.density).toBeCloseTo(0.1);
  });
  it("handles an empty database", () => {
    const x = dataReadiness({ users: 0, shops: 0, usersWithHistory: 0, userShopPairs: 0 });
    expect(x).toMatchObject({ stage: "cold_start", historyShare: 0, density: 0 });
  });
});
