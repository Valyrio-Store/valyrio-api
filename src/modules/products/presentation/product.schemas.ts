import { z } from "zod";
import { jsonField } from "../../../shared/http/schemas";
import { PRODUCT_CATEGORIES } from "../domain/product";

/** Multipart fields arrive as strings: "false" must not become true. */
const booleanField = z.union([z.boolean(), z.enum(["true", "false"]).transform((value) => value === "true")]);

const sizeSchema = z.object({
  name: z.string().trim().min(1).max(20),
  stock: z.coerce.number().int().min(0),
});

const productFields = {
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(2000),
  /** Where the store lists it. Omitted: `joyeria` on create, unchanged on update. */
  category: z.enum(PRODUCT_CATEGORIES).optional(),
  /** Listed in "Los favoritos". Omitted: false on create, unchanged on update. */
  featured: booleanField.optional(),
  /** Kilos of one unit; Cargo Trans shipping is priced from the order weight. */
  weightKg: z.coerce.number().min(0).max(999).optional(),
  price: z.coerce.number().positive(),
  manufacturingCost: z.coerce.number().min(0).optional(),
  archived: booleanField.optional(),
  sizes: jsonField(z.array(sizeSchema).min(1, "At least one size is required")),
};

/** Sent as multipart/form-data: `sizes` is a JSON string, images go in `images`. */
export const createProductSchema = z.object(productFields);

export const updateProductSchema = z.object({
  ...productFields,
  keepImages: jsonField(z.array(z.string().url())).optional(),
});

export const listProductsQuerySchema = z.object({
  status: z.enum(["available", "sold_out", "archived"]).optional(),
});
