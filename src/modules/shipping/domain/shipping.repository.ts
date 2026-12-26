import { NewShippingZone, ShippingZone, ShippingZoneChanges } from "./shipping-zone";

export interface ShippingRepository {
  /** Zones in display order; inactive ones only when asked. */
  list(includeInactive: boolean): Promise<ShippingZone[]>;
  findById(id: number): Promise<ShippingZone | null>;
  create(zone: NewShippingZone): Promise<ShippingZone>;
  update(id: number, changes: ShippingZoneChanges): Promise<ShippingZone>;
  remove(id: number): Promise<void>;
}
