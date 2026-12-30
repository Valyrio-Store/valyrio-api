import { z } from "zod";
import { passwordRule, phoneRule } from "../../../shared/http/validation-rules";
import { paginationQuery } from "../../../shared/http/schemas";

const email = z.string().trim().toLowerCase().email().max(255);

export const updateProfileSchema = z
  .object({
    email,
    phone: phoneRule.nullable(),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    address: z.string().trim().max(255),
  })
  .partial()
  .strict();

/** Staff accounts: admins and couriers. Customers register themselves. */
export const createStaffSchema = z.object({
  role: z.enum(["admin", "courier"]),
  email,
  password: passwordRule,
  phone: phoneRule.optional(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});

export const updateStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export const updateOrderAlertsSchema = z.object({
  enabled: z.boolean(),
});

export const updateRoleSchema = z.object({
  role: z.enum(["admin", "customer", "courier"]),
});

export const listUsersQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(["active", "inactive"]).optional(),
  role: z.enum(["admin", "customer", "courier"]).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
