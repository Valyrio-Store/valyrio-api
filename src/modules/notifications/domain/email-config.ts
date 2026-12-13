import { Brand } from "./brand";
import { COPY_FIELDS, CopyField, EmailCopy, EmailKey, definitionOf } from "./email-catalog";

/** What the admin changed in one email. `null` = keep the text that ships with the API. */
export type CopyOverrides = Record<CopyField, string | null>;

export interface StoredTemplate {
  key: EmailKey;
  overrides: CopyOverrides;
  enabled: boolean;
  updatedAt: Date;
}

export interface BrandOverrides {
  storeName: string | null;
  tagline: string | null;
  logoUrl: string | null;
  footerNote: string | null;
}

export const noOverrides = (): CopyOverrides =>
  Object.fromEntries(COPY_FIELDS.map((field) => [field, null])) as CopyOverrides;

export const noBrandOverrides = (): BrandOverrides => ({ storeName: null, tagline: null, logoUrl: null, footerNote: null });

/** Port: where the admin's email customizations are kept. */
export interface EmailConfigStore {
  listTemplates(): Promise<StoredTemplate[]>;
  getTemplate(key: EmailKey): Promise<StoredTemplate | null>;
  saveTemplate(key: EmailKey, overrides: CopyOverrides, enabled: boolean): Promise<StoredTemplate>;
  deleteTemplate(key: EmailKey): Promise<void>;
  getBrand(): Promise<BrandOverrides>;
  saveBrand(overrides: BrandOverrides): Promise<BrandOverrides>;
}

/** Applies the admin's overrides on top of the shipped text. */
export const mergeCopy = (key: EmailKey, overrides: Partial<Record<CopyField, string | null>>): EmailCopy => {
  const defaults = definitionOf(key).defaults;
  return Object.fromEntries(COPY_FIELDS.map((field) => [field, overrides[field] ?? defaults[field]])) as EmailCopy;
};

/** Applies the admin's store identity on top of the configured brand. */
export const mergeBrand = (base: Brand, overrides: BrandOverrides): Brand => ({
  ...base,
  storeName: overrides.storeName ?? base.storeName,
  tagline: overrides.tagline ?? base.tagline,
  logoSrc: overrides.logoUrl ?? base.logoSrc,
  footerNote: overrides.footerNote ?? base.footerNote,
});

/** What the senders ask before every email: the brand and the text to use, and whether it is switched on. */
export interface EmailConfig {
  brand(): Promise<Brand>;
  copy(key: EmailKey): Promise<{ copy: EmailCopy; enabled: boolean }>;
}

/** Shipped text and the given brand, no database. Used by tests and while nothing is customized. */
export const staticEmailConfig = (brand: Brand): EmailConfig => ({
  brand: async () => brand,
  copy: async (key) => ({ copy: definitionOf(key).defaults, enabled: true }),
});
