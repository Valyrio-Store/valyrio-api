import { describe, expect, it } from "vitest";
import { SettingsService } from "../src/modules/settings/application/settings.service";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get: async (key: string) => data.get(key) ?? null,
    set: async (key: string, value: string) => void data.set(key, value),
  } as never;
}

describe("exchange rate setting", () => {
  it("uses the default until the admin saves one", async () => {
    expect(await new SettingsService(memory(), 20, 37).exchangeRateNio()).toBe(37);
  });

  it("uses the rate the admin saved", async () => {
    const service = new SettingsService(memory(), 20, 37);
    await service.update({ exchangeRateNio: 37.4 });
    expect(await service.exchangeRateNio()).toBe(37.4);
    expect((await service.get()).exchangeRateNio).toBe(37.4);
  });

  it("falls back to the default when the stored value is not a positive number", async () => {
    expect(await new SettingsService(memory({ exchange_rate_nio_per_usd: "0" }), 20, 37).exchangeRateNio()).toBe(37);
  });
});
