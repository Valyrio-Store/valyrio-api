import { z } from "zod";
import { deliverySchema } from "../../orders/presentation/order.schemas";

export const createPayPalPaymentSchema = z.object({ delivery: deliverySchema });

export const paypalOrderParamsSchema = z.object({
  paypalOrderId: z.string().trim().min(1).max(64),
});
