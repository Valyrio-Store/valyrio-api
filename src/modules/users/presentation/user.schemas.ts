import { z } from "zod";

export const updateProfileSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(255),
    phone: z.string().trim().max(30).nullable(),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    address: z.string().trim().max(255),
  })
  .partial()
  .strict();

export const updateStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});
