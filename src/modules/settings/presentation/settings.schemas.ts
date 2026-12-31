import { z } from "zod";

export const updateSettingsSchema = z
  .object({
    /** Córdobas, up to two decimals. 0 makes the dedication free. */
    dedicationFeeNio: z.number().min(0).max(10_000).multipleOf(0.01),
    /** Shows PayPal at checkout and accepts new PayPal payments. */
    paypalEnabled: z.boolean(),
    /** Córdobas per US$ 1. Set by the store owner. */
    exchangeRateNio: z.number().positive().max(1000).multipleOf(0.01),
  })
  .partial()
  .strict();
