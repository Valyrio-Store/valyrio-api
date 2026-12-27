import { PrismaClient, ShippingZone as ShippingZoneRecord } from "@prisma/client";
import { NewShippingZone, ShippingCarrier, ShippingZone, ShippingZoneChanges } from "../domain/shipping-zone";
import { ShippingRepository } from "../domain/shipping.repository";

const toZone = (record: ShippingZoneRecord): ShippingZone => ({
  id: record.id,
  group: record.group,
  name: record.name,
  carrier: record.carrier as ShippingCarrier,
  priceNio: record.priceNio?.toNumber() ?? null,
  active: record.active,
  sortOrder: record.sortOrder,
});

export class PrismaShippingRepository implements ShippingRepository {
  constructor(private readonly db: PrismaClient) {}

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
