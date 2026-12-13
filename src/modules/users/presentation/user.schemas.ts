import { z } from "zod";
import { paginationQuery } from "../../../shared/http/schemas";

const email = z.string().trim().toLowerCase().email().max(255);

export const updateProfileSchema = z
  .object({
    email,
    phone: z.string().trim().max(30).nullable(),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    address: z.string().trim().max(255),
  })
  .partial()
  .strict();

export const createAdminSchema = z.object({
  role: z.literal("admin"),
  email,
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});

export const updateStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export const listUsersQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(["active", "inactive"]).optional(),
  role: z.enum(["admin", "customer"]).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
