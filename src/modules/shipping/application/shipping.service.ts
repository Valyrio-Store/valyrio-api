import { BusinessRuleError, ConflictError, NotFoundError } from "../../../shared/domain/errors";
import { NewShippingZone, ShippingQuote, ShippingZone, ShippingZoneChanges } from "../domain/shipping-zone";
import { ShippingRepository } from "../domain/shipping.repository";

export class ShippingService {
  constructor(private readonly zones: ShippingRepository) {}

  /** What the checkout offers: active zones only. */
  listAvailable(): Promise<ShippingZone[]> {
    return this.zones.list(false);
  }

  listAll(): Promise<ShippingZone[]> {
    return this.zones.list(true);
  }

  async create(input: NewShippingZone): Promise<ShippingZone> {
    try {
      return await this.zones.create(input);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError(`"${input.name}" already exists in "${input.group}"`);
      throw error;
    }
  }

  async update(id: number, changes: ShippingZoneChanges): Promise<ShippingZone> {
    await this.get(id);
    try {
      return await this.zones.update(id, changes);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError("Another zone already has that name in that group");
      throw error;
    }
  }

  async remove(id: number): Promise<void> {
    await this.get(id);
    await this.zones.remove(id);
  }

  /**
   * The delivery fee for a checkout. The price always comes from here, never from the
   * request, so a customer cannot choose what to pay.
   */
  async quote(zoneId: number): Promise<ShippingQuote> {
    const zone = await this.zones.findById(zoneId);
    if (!zone) throw new NotFoundError("Shipping zone");
    if (!zone.active) throw new BusinessRuleError(`We do not deliver to ${zone.name} right now`);
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      carrier: zone.carrier,
      amountNio: zone.priceNio ?? 0,
      toBeArranged: zone.priceNio === null,
    };
  }

  private async get(id: number): Promise<ShippingZone> {
    const zone = await this.zones.findById(id);
    if (!zone) throw new NotFoundError("Shipping zone");
    return zone;
  }
}

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
