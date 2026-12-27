export const SHIPPING_CARRIERS = ["local", "cargo_trans"] as const;
export type ShippingCarrier = (typeof SHIPPING_CARRIERS)[number];

export interface ShippingZone {
  id: number;
  /** Heading the zone is listed under, e.g. a Managua district. */
  group: string;
  name: string;
  carrier: ShippingCarrier;
  /** Córdobas. Null: the price is agreed with the carrier and is not added to the order. */
  priceNio: number | null;
  active: boolean;
  sortOrder: number;
}

export interface NewShippingZone {
  group: string;
  name: string;
  carrier: ShippingCarrier;
  priceNio: number | null;
}

export type ShippingZoneChanges = Partial<NewShippingZone & { active: boolean }>;

/** What a checkout pays for delivery, frozen from the zone at that moment. */
export interface ShippingQuote {
  zoneId: number;
  zoneName: string;
  carrier: ShippingCarrier;
  /** Córdobas added to the order; 0 when the carrier is paid separately. */
  amountNio: number;
  /** True when the price is agreed with the carrier and not part of the order total. */
  toBeArranged: boolean;
}
