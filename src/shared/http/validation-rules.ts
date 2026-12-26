import { z } from "zod";

/** New passwords: 8 to 128 characters with at least one letter and one number. */
export const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Za-z]/, "Password must include at least one letter")
  .regex(/\d/, "Password must include at least one number");

/**
 * Phone numbers: digits with an optional leading `+`, spaces, dashes, dots and parentheses,
 * 8 to 15 digits in total (E.164 limit). An empty string means "no phone".
 */
export const phoneRule = z
  .string()
  .trim()
  .max(25, "Phone number is too long")
  .refine((value) => value === "" || /^\+?[\d\s().-]+$/.test(value), "Phone number can only contain digits, spaces and + - ( ) .")
  .refine((value) => value === "" || (value.match(/\d/g)?.length ?? 0) >= 8, "Phone number must have at least 8 digits")
  .refine((value) => (value.match(/\d/g)?.length ?? 0) <= 15, "Phone number must have at most 15 digits");
