import { z } from "zod";
import { idParam } from "../../../shared/http/schemas";

export const cartItemParamsSchema = z.object({ itemId: idParam });

export const addCartItemSchema = z.object({
  productId: idParam,
  quantity: z.coerce.number().int().min(1).max(99).default(1),
  size: z.string().trim().min(1).optional(),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(99),
  size: z.string().trim().min(1).optional(),
});
