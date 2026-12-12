import { z } from "zod";

export const idParam = z.coerce.number().int().positive();

export const idParamsSchema = z.object({ id: idParam });
export const userIdParamsSchema = z.object({ userId: idParam });

/** Parses a JSON string sent as a multipart field (e.g. `sizes` in product forms). */
export const jsonField = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, schema);
