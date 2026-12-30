import { describe, expect, it } from "vitest";
import { SettingsService } from "../src/modules/settings/application/settings.service";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get: async (key: string) => data.get(key) ?? null,
    set: async (key: string, value: string) => void data.set(key, value),
  } as never;
}

describe("PayPal feature flag", () => {
  it("is off until an admin turns it on", async () => {
    expect(await new SettingsService(memory(), 20).paypalEnabled()).toBe(false);
    expect((await new SettingsService(memory(), 20).get()).paypalEnabled).toBe(false);
  });

  it("can be switched on and off, and the change is read back", async () => {
    const service = new SettingsService(memory(), 20);
    await service.update({ paypalEnabled: true });
    expect(await service.paypalEnabled()).toBe(true);
    await service.update({ paypalEnabled: false });
    expect(await service.paypalEnabled()).toBe(false);
  });

  it("reads a stored value of true", async () => {
    expect(await new SettingsService(memory({ paypal_enabled: "true" }), 20).paypalEnabled()).toBe(true);
  });
});
