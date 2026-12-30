import { z } from "zod";
import { passwordRule, phoneRule } from "../../../shared/http/validation-rules";

const email = z.string().trim().toLowerCase().email().max(255);
const password = passwordRule;

export const registerSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email,
  address: z.string().trim().min(1).max(255),
  // Required for new customers: the store and the courier need a number to reach them.
  phone: phoneRule.refine((v) => v !== "", "Phone number is required"),
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});

export const googleLoginSchema = z.object({
  idToken: z.string().min(1),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: password,
});
