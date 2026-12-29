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
  JWT_EXPIRES_IN: z.string().default("15m"),
  GOOGLE_CLIENT_ID: z.string().default(""),

  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_PRODUCTS_BUCKET: z.string().default("products"),
  SUPABASE_AVATARS_BUCKET: z.string().default("avatar"),
  /** Where the email logo is stored. Defaults to the products bucket, which already exists. */
  SUPABASE_BRANDING_BUCKET: z.string().default("products"),

  PAYPAL_CLIENT_ID: z.string().min(1),
  PAYPAL_CLIENT_SECRET: z.string().min(1),
  PAYPAL_ENVIRONMENT: z.enum(["sandbox", "production"]).default("production"),
  // Córdobas per US dollar. Product prices are stored in NIO, PayPal charges USD.
  EXCHANGE_RATE_NIO_PER_USD: z.coerce.number().positive().default(36.5),

  MAIL_USER: z.string().default(""),
  MAIL_PASS: z.string().default(""),
  MAIL_FROM_NAME: z.string().default("Valyrio"),
  /** How email is delivered: "smtp" (Gmail), or an HTTPS API for hosts that block SMTP (Render/Railway free). */
  EMAIL_PROVIDER: z.enum(["smtp", "resend", "brevo"]).default("smtp"),
  EMAIL_API_KEY: z.string().default(""),
  /** Verified sender address for the API providers. Defaults to MAIL_USER. */
  MAIL_FROM_ADDRESS: z.string().default(""),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),

  STORE_NAME: z.string().default("Valyrio Plus"),
  // Digits only, with country code (e.g. 50588887777). Customers send their order here.
  STORE_WHATSAPP_NUMBER: z.string().regex(/^\d{8,15}$/, "digits only, with country code"),
  // Day boundaries for reports and date filters.
  STORE_TIMEZONE: z.string().default("America/Managua"),
  // Look of the emails.
  STORE_TAGLINE: z.string().default("Accesorios que hablan por ti"),
  STORE_INSTAGRAM: z.string().default("valyrio_plus"),
  STORE_ADDRESS: z.string().default("Shopping Holic, Altamira"),
  STORE_CITY: z.string().default("Managua, Nicaragua"),
  // Córdobas. Shown in the emails as the free-shipping perk.
  /** Fee for a dedication card until an admin sets one from the panel. */
  DEDICATION_FEE_NIO: z.coerce.number().min(0).default(20),
  STORE_FREE_SHIPPING_FROM: z.coerce.number().positive().default(1500),
  // Optional public URL that replaces the logo bundled in assets/email/logo.png.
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
