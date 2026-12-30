export interface CargoTier {
  /** Upper kilo limit of the band, inclusive. */
  maxKg: number;
  priceNio: number;
}

export interface CargoRate {
  tiers: CargoTier[];
  /** Córdobas per extra kilo above the last tier, rounded up. */
  extraKgNio: number;
}

/**
 * Price of a Cargo Trans shipment for a total weight. The first band that fits the
 * weight is used; above the last band, each started kilo costs the extra rate.
 * Throws when the route has no bands, so a bad table never quotes a zero price.
 */
export const cargoPriceNio = (rate: CargoRate, weightKg: number): number => {
  const tiers = [...rate.tiers].sort((a, b) => a.maxKg - b.maxKg);
  const last = tiers.at(-1);
  if (!last) throw new Error("A Cargo Trans route needs at least one weight band");
  const band = tiers.find((tier) => weightKg <= tier.maxKg);
  if (band) return band.priceNio;
  const extraKilos = Math.ceil(weightKg - last.maxKg);
  return round2(last.priceNio + extraKilos * rate.extraKgNio);
};

const round2 = (value: number): number => Math.round(value * 100) / 100;
