import { BusinessRuleError, ConflictError, NotFoundError } from "../../../shared/domain/errors";
import { CargoRoute, NewShippingZone, ShippingQuote, ShippingZone, ShippingZoneChanges } from "../domain/shipping-zone";
import { ShippingRepository } from "../domain/shipping.repository";
import { cargoPriceNio } from "../domain/cargo-rate";

export class ShippingService {
  constructor(private readonly zones: ShippingRepository) {}

  /** What the checkout offers: active zones only. */
  async listAvailable(): Promise<ShippingZone[]> {
    return (await this.zones.list(false)).filter(isDeliverable);
  }

  /** True when the zone is priced by weight, so products without weight block the checkout. */
  async needsWeight(zoneId: number): Promise<boolean> {
    const zone = await this.zones.findById(zoneId);
    return zone?.carrier === "cargo_trans";
  }

  listRoutes(): Promise<CargoRoute[]> {
    return this.zones.listRoutes();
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
  async quote(zoneId: number, weightKg = 0): Promise<ShippingQuote> {
    const zone = await this.zones.findById(zoneId);
    if (!zone) throw new NotFoundError("Shipping zone");
    if (!zone.active) throw new BusinessRuleError(`We do not deliver to ${zone.name} right now`);

    if (zone.carrier === "cargo_trans") {
      // Cargo Trans is priced by the weight of the whole order on the route of the destination.
      const route = zone.routeId === null ? null : await this.zones.findRoute(zone.routeId);
      if (!route) throw new BusinessRuleError(`We do not deliver to ${zone.name} yet`);
      if (weightKg <= 0) throw new BusinessRuleError(`Falta el peso de los productos para calcular el envío a ${zone.name} por Cargo Trans`);
      return {
        zoneId: zone.id,
        zoneName: zone.name,
        carrier: zone.carrier,
        amountNio: cargoPriceNio(route.rate, weightKg),
        toBeArranged: false,
      };
    }

    if (zone.priceNio === null) throw new BusinessRuleError(`We do not deliver to ${zone.name} yet`);
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      carrier: zone.carrier,
      amountNio: zone.priceNio,
      toBeArranged: false,
    };
  }

  private async get(id: number): Promise<ShippingZone> {
    const zone = await this.zones.findById(id);
    if (!zone) throw new NotFoundError("Shipping zone");
    return zone;
  }
}

/** Zones the store delivers itself with a fixed price, and Cargo Trans destinations with a route. */
const isDeliverable = (zone: ShippingZone): boolean =>
  (zone.carrier === "local" && zone.priceNio !== null) || (zone.carrier === "cargo_trans" && zone.routeId !== null);

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
