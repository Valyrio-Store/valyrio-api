import { z } from "zod";
import { idParam } from "../../../shared/http/schemas";
import { SHIPPING_CARRIERS } from "../domain/shipping-zone";

const text = (max: number) => z.string().trim().min(1).max(max);
/** Córdobas, with cents; null means "agreed with the carrier". */
const price = z.number().min(0).max(100000).multipleOf(0.01).nullable();

export const createZoneSchema = z.object({
  group: text(120),
  name: text(120),
  carrier: z.enum(SHIPPING_CARRIERS).default("local"),
  priceNio: price.default(null),
});

export const updateZoneSchema = z
  .object({
    group: text(120),
    name: text(120),
    carrier: z.enum(SHIPPING_CARRIERS),
    priceNio: price,
    active: z.boolean(),
  })
  .partial()
  .strict()
  .refine((changes) => Object.keys(changes).length > 0, "Send at least one field to change");

export const zoneIdParamsSchema = z.object({ id: idParam });
