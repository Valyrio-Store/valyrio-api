import { z } from "zod";

export const paypalOrderParamsSchema = z.object({
  paypalOrderId: z.string().trim().min(1).max(64),
});
