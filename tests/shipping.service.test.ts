import { describe, expect, it } from "vitest";
import { ShippingService } from "../src/modules/shipping/application/shipping.service";
import { ShippingZone } from "../src/modules/shipping/domain/shipping-zone";
import { ShippingRepository } from "../src/modules/shipping/domain/shipping.repository";

const zone = (overrides: Partial<ShippingZone>): ShippingZone => ({
  id: 1, group: "Distrito I", name: "Altamira", carrier: "local", priceNio: 70, routeId: null, active: true, sortOrder: 0, ...overrides,
});

const primariaA = {
  id: 1, code: "primaria_a", name: "Ruta primaria A", sortOrder: 0,
  rate: { extraKgNio: 21, tiers: [{ maxKg: 5, priceNio: 137 }, { maxKg: 10, priceNio: 220 }, { maxKg: 30, priceNio: 529 }] },
};

function serviceWith(zones: ShippingZone[]) {
  const repo = {
    list: async (all: boolean) => zones.filter((z) => all || z.active),
    findById: async (id: number) => zones.find((z) => z.id === id) ?? null,
    listRoutes: async () => [primariaA],
    findRoute: async (id: number) => (id === primariaA.id ? primariaA : null),
  } as unknown as ShippingRepository;
  return new ShippingService(repo);
}

describe("ShippingService.quote", () => {
  const service = serviceWith([
    zone({}),
    zone({ id: 2, name: "León", group: "Cargotrans · Ruta primaria A", carrier: "cargo_trans", priceNio: null, routeId: 1 }),
    zone({ id: 4, name: "Sin ruta", group: "Cargotrans · Ruta primaria A", carrier: "cargo_trans", priceNio: null }),
    zone({ id: 3, name: "Cerrada", active: false }),
  ]);

  it("charges the price stored for the zone", async () => {
    expect(await service.quote(1)).toMatchObject({ amountNio: 70, toBeArranged: false, zoneName: "Altamira" });
  });

  it("prices a Cargo Trans destination by the weight of the order", async () => {
    expect(await service.quote(2, 3)).toMatchObject({ amountNio: 137, toBeArranged: false, carrier: "cargo_trans" });
    expect(await service.quote(2, 7)).toMatchObject({ amountNio: 220 });
    expect(await service.quote(2, 31)).toMatchObject({ amountNio: 529 + 21 * 1 });
  });

  it("refuses a Cargo Trans destination without a route, and an order with no weight", async () => {
    await expect(service.quote(4, 3)).rejects.toThrow(/yet/);
    await expect(service.quote(2, 0)).rejects.toThrow(/no weight/);
  });

  it("refuses inactive and unknown zones", async () => {
    await expect(service.quote(3)).rejects.toThrow(/do not deliver/);
    await expect(service.quote(99)).rejects.toThrow(/not found/i);
  });

  it("lists only active zones to the checkout", async () => {
    expect((await service.listAvailable()).map((z) => z.id)).toEqual([1, 2]);
  });
});
