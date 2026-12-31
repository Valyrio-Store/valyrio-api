import { describe, expect, it } from "vitest";
import { CheckoutPlanner } from "../src/modules/orders/application/checkout-planner";
import { buildWhatsAppMessage } from "../src/modules/orders/domain/whatsapp-message";
import { SettingsService } from "../src/modules/settings/application/settings.service";
import { SettingsRepository } from "../src/modules/settings/domain/settings.repository";

const memory = (initial: Record<string, string> = {}): SettingsRepository => {
  const data = { ...initial };
  return { get: async (key) => data[key] ?? null, set: async (key, value) => void (data[key] = value) };
};

describe("SettingsService dedication fee", () => {
  it("uses the default until an admin saves a value", async () => {
    expect(await new SettingsService(memory(), 20).dedicationFeeNio()).toBe(20);
  });

  it("returns the saved value after an update, including zero", async () => {
    const service = new SettingsService(memory(), 20);
    expect(await service.update({ dedicationFeeNio: 35.5 })).toEqual({ dedicationFeeNio: 35.5, paypalEnabled: false, exchangeRateNio: 37 });
    expect(await service.dedicationFeeNio()).toBe(35.5);
    await service.update({ dedicationFeeNio: 0 });
    expect(await service.dedicationFeeNio()).toBe(0);
  });

  it("falls back to the default when the stored value is not a valid number", async () => {
    expect(await new SettingsService(memory({ dedication_fee_nio: "abc" }), 20).dedicationFeeNio()).toBe(20);
  });
});

describe("CheckoutPlanner dedication", () => {
  const product = { id: 1, name: "Anillo", description: "x", price: 100, status: "available", stock: 5, sizes: [] };
  const planner = (fee: number) =>
    new CheckoutPlanner(
      { findByUser: async () => ({ items: [{ productId: 1, name: "Anillo", quantity: 2, size: null }] }) } as never,
      { findById: async () => product } as never,
      { quote: async () => ({ zoneId: 1, zoneName: "Altamira", carrier: "local", amountNio: 70, toBeArranged: false }), needsWeight: async () => false } as never,
      new SettingsService(memory({ dedication_fee_nio: String(fee) }), 20),
    );

  it("adds the fee set by the store to the total", async () => {
    const plan = await planner(25).plan(1, 1, "Feliz aniversario");
    expect(plan.dedication).toEqual({ message: "Feliz aniversario", amountNio: 25 });
    expect(plan.totalNio).toBe(200 + 70 + 25);
  });

  it("charges nothing without a dedication", async () => {
    const plan = await planner(25).plan(1, 1);
    expect(plan.dedication).toBeNull();
    expect(plan.totalNio).toBe(270);
  });
});

describe("WhatsApp message", () => {
  it("includes the dedication and its fee", () => {
    const text = buildWhatsAppMessage({
      storeName: "Valyrio",
      code: "VAL-000001",
      items: [],
      total: 290,
      currency: "NIO",
      delivery: { address: "x", phone: "y", notes: null },
      dedication: { message: "Para Ana", amountNio: 20 },
    } as never);
    expect(text).toMatch(/Dedicatoria \(.*20.*\): Para Ana/);
  });
});
