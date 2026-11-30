// ★ C806 — a car's tax write-off is capped each year (IRC §280F); what the cap holds back comes off later.
import { describe, it, expect } from "vitest";
import { taxDepreciationFor, autoCapFor, scheduleCBreakdown } from "../src/lib/taxGuidance.js";
import { taxPacketRows } from "../src/lib/taxPacket.js";

const car = { id: "c", cost: 45000, in_service_date: "2026-03-01", useful_life_months: 60, description: "Toyota RAV4" };
const at = (a, year) => taxDepreciationFor({ assets: [a], year });

describe("C806 — the IRS yearly car limit", () => {
  it("★★★ a $45,000 car bought in 2026: $20,300, then $19,800, then the rest — never more than it cost", () => {
    expect(at(car, 2026)).toEqual({ tax: 20300, bookTracked: 0, vehicleCapped: 24700 });
    expect(at(car, 2027).tax).toBe(19800);
    expect(at(car, 2028).tax).toBe(4900);
    expect(at(car, 2029).tax).toBe(0);
    expect([2026, 2027, 2028, 2029, 2030].reduce((s, y) => s + at(car, y).tax, 0)).toBe(45000);
  });
  it("★★★ an expensive car keeps coming off at the later-year limit until its cost is used up", () => {
    const big = { ...car, cost: 80000 };
    const ys = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035].map((y) => at(big, y).tax);
    expect(ys.slice(0, 5)).toEqual([20300, 19800, 11900, 7160, 7160]);
    expect(ys.reduce((s, v) => s + v, 0)).toBeLessThanOrEqual(80000);
  });
  it("★★ the limit is the one for the year the car went into use; year 1 without bonus is $8,000 lower", () => {
    expect(at({ ...car, in_service_date: "2024-06-01" }, 2024).tax).toBe(20400);
    expect(at({ ...car, in_service_date: "2025-06-01" }, 2025).tax).toBe(20200);
    expect(autoCapFor(2026, 1, true)).toBe(20300);
    expect(autoCapFor(2026, 1, false)).toBe(12300);
    expect(autoCapFor(2026, 4, true)).toBe(7160);
    expect(at({ ...car, in_service_date: "2016-06-01", cost: 30000 }, 2016).tax).toBeLessThanOrEqual(autoCapFor(2016, 1, true));
  });
  it("★★★ not a car → no limit; a cheap car the limit doesn't touch → nothing held back", () => {
    expect(at({ ...car, description: "Sony camera and lenses" }, 2026)).toEqual({ tax: 45000, bookTracked: 0 });
    expect(at({ ...car, cost: 15000 }, 2026)).toEqual({ tax: 15000, bookTracked: 0 });
  });
  it("★★ the line shows what was held back, and the tax packet says why", () => {
    const sc = scheduleCBreakdown([], 2026, { depreciation: at(car, 2026) });
    const L13 = sc.rows.find((r) => r.line === "13");
    expect(L13.deductible).toBe(20300);
    expect(L13.vehicleCapped).toBe(24700);
    const packet = taxPacketRows({ year: 2026, est: { revenue: 0, net: 0 }, deductions: [{ line: "13", label: "Equipment", amount: 20300, raw: 0, taxAdjusted: true, vehicleCapped: 24700 }], profile: {} });
    expect(JSON.stringify(packet)).toContain("held back by the IRS yearly car limit");
  });
});
