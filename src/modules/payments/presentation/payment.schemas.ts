import { z } from "zod";
import { dedicationSchema, deliverySchema } from "../../orders/presentation/order.schemas";

export const createPayPalPaymentSchema = z.object({ delivery: deliverySchema, dedication: dedicationSchema });

export const paypalOrderParamsSchema = z.object({
  paypalOrderId: z.string().trim().min(1).max(64),
});
