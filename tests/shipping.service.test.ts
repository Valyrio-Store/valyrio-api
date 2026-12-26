import { describe, expect, it } from "vitest";
import { ShippingService } from "../src/modules/shipping/application/shipping.service";
import { ShippingZone } from "../src/modules/shipping/domain/shipping-zone";
import { ShippingRepository } from "../src/modules/shipping/domain/shipping.repository";

const zone = (overrides: Partial<ShippingZone>): ShippingZone => ({
  id: 1, group: "Distrito I", name: "Altamira", carrier: "local", priceNio: 70, active: true, sortOrder: 0, ...overrides,
});

function serviceWith(zones: ShippingZone[]) {
  const repo = {
    list: async (all: boolean) => zones.filter((z) => all || z.active),
    findById: async (id: number) => zones.find((z) => z.id === id) ?? null,
  } as unknown as ShippingRepository;
  return new ShippingService(repo);
}

describe("ShippingService.quote", () => {
  const service = serviceWith([
    zone({}),
    zone({ id: 2, name: "León", carrier: "cargo_trans", priceNio: null }),
    zone({ id: 3, name: "Cerrada", active: false }),
  ]);

  it("charges the price stored for the zone", async () => {
    expect(await service.quote(1)).toMatchObject({ amountNio: 70, toBeArranged: false, zoneName: "Altamira" });
  });

  it("adds nothing for Cargo Trans zones, which the customer pays on arrival", async () => {
    expect(await service.quote(2)).toMatchObject({ amountNio: 0, toBeArranged: true, carrier: "cargo_trans" });
  });

  it("refuses inactive and unknown zones", async () => {
    await expect(service.quote(3)).rejects.toThrow(/do not deliver/);
    await expect(service.quote(99)).rejects.toThrow(/not found/i);
  });

  it("lists only active zones to the checkout", async () => {
    expect((await service.listAvailable()).map((z) => z.id)).toEqual([1, 2]);
  });
});
