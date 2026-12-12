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

/** `?page=1&limit=20` (limit up to 100). */
export const paginationQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

/** A calendar date, `YYYY-MM-DD`. */
export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date");
