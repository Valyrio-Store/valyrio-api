import { describe, expect, it } from "vitest";
import { cargoPriceNio } from "../src/modules/shipping/domain/cargo-rate";

// Primaria A, as printed on the Cargo Trans tariff (Oct 2025 - Oct 2026).
const primariaA = {
  extraKgNio: 21,
  tiers: [
    { maxKg: 5, priceNio: 137 },
    { maxKg: 10, priceNio: 220 },
    { maxKg: 15, priceNio: 275 },
    { maxKg: 20, priceNio: 311 },
    { maxKg: 25, priceNio: 380 },
    { maxKg: 30, priceNio: 529 },
  ],
};

describe("cargoPriceNio", () => {
  it("uses the band the weight falls in, with the upper limit inclusive", () => {
    expect(cargoPriceNio(primariaA, 0.01)).toBe(137);
    expect(cargoPriceNio(primariaA, 5)).toBe(137);
    expect(cargoPriceNio(primariaA, 5.01)).toBe(220);
    expect(cargoPriceNio(primariaA, 30)).toBe(529);
  });

  it("charges each started extra kilo above the last band", () => {
    expect(cargoPriceNio(primariaA, 30.5)).toBe(529 + 21);
    expect(cargoPriceNio(primariaA, 31)).toBe(529 + 21);
    expect(cargoPriceNio(primariaA, 32.2)).toBe(529 + 3 * 21);
  });

  it("works for a route with a single band", () => {
    const especialB = { extraKgNio: 99, tiers: [{ maxKg: 5, priceNio: 683 }] };
    expect(cargoPriceNio(especialB, 4)).toBe(683);
    expect(cargoPriceNio(especialB, 6)).toBe(683 + 99);
  });

  it("sorts the bands itself, so the table order does not matter", () => {
    const shuffled = { extraKgNio: 21, tiers: [...primariaA.tiers].reverse() };
    expect(cargoPriceNio(shuffled, 7)).toBe(220);
  });

  it("refuses a route with no bands", () => {
    expect(() => cargoPriceNio({ extraKgNio: 21, tiers: [] }, 1)).toThrow(/weight band/);
  });
});
