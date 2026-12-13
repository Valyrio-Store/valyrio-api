import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean)),

  DATABASE_URL: z.string().min(1),

  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  GOOGLE_CLIENT_ID: z.string().default(""),

  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_PRODUCTS_BUCKET: z.string().default("products"),
  SUPABASE_AVATARS_BUCKET: z.string().default("avatar"),

  PAYPAL_CLIENT_ID: z.string().min(1),
  PAYPAL_CLIENT_SECRET: z.string().min(1),
  PAYPAL_ENVIRONMENT: z.enum(["sandbox", "production"]).default("production"),
  // Córdobas per US dollar. Product prices are stored in NIO, PayPal charges USD.
  EXCHANGE_RATE_NIO_PER_USD: z.coerce.number().positive().default(36.5),

  MAIL_USER: z.string().default(""),
  MAIL_PASS: z.string().default(""),
  MAIL_FROM_NAME: z.string().default("Valyrio"),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),

  STORE_NAME: z.string().default("Valyrio Plus"),
  // Digits only, with country code (e.g. 50588887777). Customers send their order here.
  STORE_WHATSAPP_NUMBER: z.string().regex(/^\d{8,15}$/, "digits only, with country code"),
  // Day boundaries for reports and date filters.
  STORE_TIMEZONE: z.string().default("America/Managua"),
  // Look of the emails.
  STORE_TAGLINE: z.string().default("Descubre más"),
  STORE_BRAND_COLOR: z.string().regex(/^#[0-9a-fA-F]{6}$/, "use a 6-digit hex color, e.g. #111111").default("#111111"),
  STORE_LOGO_URL: z.string().url().optional().or(z.literal("")).transform((value) => value || null),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join("\n")}`);
  }
  return parsed.data;
}

export const env = loadEnv();
