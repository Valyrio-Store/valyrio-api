import { z } from "zod";

export const updateSettingsSchema = z
  .object({
    /** Córdobas, up to two decimals. 0 makes the dedication free. */
    dedicationFeeNio: z.number().min(0).max(10_000).multipleOf(0.01),
  })
  .partial()
  .strict();
