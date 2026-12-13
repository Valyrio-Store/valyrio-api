import { z } from "zod";
import { COPY_FIELDS } from "../domain/email-catalog";

const copyShape = Object.fromEntries(COPY_FIELDS.map((field) => [field, z.string().nullable().optional()])) as Record<
  (typeof COPY_FIELDS)[number],
  z.ZodOptional<z.ZodNullable<z.ZodString>>
>;

/** Texts of one email. `null` restores the shipped text for that field. */
export const copySchema = z.object(copyShape).strict();

export const keyParamsSchema = z.object({ key: z.string().min(1).max(60) });

export const updateTemplateSchema = z.object({ copy: copySchema.optional(), enabled: z.boolean().optional() }).strict();

/** `copy` is an unsaved draft to preview or test-send. */
export const draftSchema = z.object({ copy: copySchema.optional() }).strict();

const nullableText = z.string().nullable().optional();
export const updateBrandingSchema = z
  .object({ storeName: nullableText, tagline: nullableText, logoUrl: nullableText, footerNote: nullableText })
  .strict();
