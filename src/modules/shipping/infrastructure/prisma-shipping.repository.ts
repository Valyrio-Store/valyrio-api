import { CargoRoute as CargoRouteRecord, CargoRateTier, PrismaClient, ShippingZone as ShippingZoneRecord } from "@prisma/client";
import { NewShippingZone, ShippingCarrier, ShippingZone, ShippingZoneChanges, CargoRoute } from "../domain/shipping-zone";
import { ShippingRepository } from "../domain/shipping.repository";

const toZone = (record: ShippingZoneRecord): ShippingZone => ({
  id: record.id,
  group: record.group,
  name: record.name,
  carrier: record.carrier as ShippingCarrier,
  priceNio: record.priceNio?.toNumber() ?? null,
  routeId: record.routeId,
  active: record.active,
  sortOrder: record.sortOrder,
});

const toRoute = (record: CargoRouteRecord & { tiers: CargoRateTier[] }): CargoRoute => ({
  id: record.id,
  code: record.code,
  name: record.name,
  rate: {
    extraKgNio: record.extraKgNio.toNumber(),
    tiers: record.tiers.map((tier) => ({ maxKg: tier.maxKg.toNumber(), priceNio: tier.priceNio.toNumber() })),
  },
  sortOrder: record.sortOrder,
});

export class PrismaShippingRepository implements ShippingRepository {
  constructor(private readonly db: PrismaClient) {}

  async listRoutes(): Promise<CargoRoute[]> {
    const records = await this.db.cargoRoute.findMany({ include: { tiers: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    return records.map(toRoute);
  }

  async findRoute(id: number): Promise<CargoRoute | null> {
    const record = await this.db.cargoRoute.findUnique({ where: { id }, include: { tiers: true } });
    return record && toRoute(record);
  }

  async list(includeInactive: boolean): Promise<ShippingZone[]> {
    const records = await this.db.shippingZone.findMany({
      where: includeInactive ? undefined : { active: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return records.map(toZone);
  }

  async findById(id: number): Promise<ShippingZone | null> {
    const record = await this.db.shippingZone.findUnique({ where: { id } });
    return record && toZone(record);
  }

  async create(zone: NewShippingZone): Promise<ShippingZone> {
    // A new zone goes to the end of its group; groups keep the order they were first seeded in.
    const sibling = await this.db.shippingZone.findFirst({ where: { group: zone.group }, orderBy: { sortOrder: "desc" } });
    const last = await this.db.shippingZone.aggregate({ _max: { sortOrder: true } });
    const sortOrder = sibling ? sibling.sortOrder : (last._max.sortOrder ?? -1) + 1;
    return toZone(await this.db.shippingZone.create({ data: { ...zone, sortOrder } }));
  }

  async update(id: number, changes: ShippingZoneChanges): Promise<ShippingZone> {
    return toZone(await this.db.shippingZone.update({ where: { id }, data: changes }));
  }

  async remove(id: number): Promise<void> {
    await this.db.shippingZone.delete({ where: { id } });
  }
}
