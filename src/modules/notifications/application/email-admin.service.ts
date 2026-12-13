import { BusinessRuleError, ErrorDetail, ExternalServiceError, NotFoundError, ValidationError } from "../../../shared/domain/errors";
import { ALLOWED_IMAGE_TYPES, FileStorage, UploadedFile } from "../../../shared/application/file-storage";
import { Brand } from "../domain/brand";
import {
  COPY_FIELDS,
  COPY_LIMITS,
  CopyField,
  EMAIL_DEFINITIONS,
  EmailCopy,
  EmailDefinition,
  EmailKey,
  REQUIRED_FIELDS,
  definitionOf,
  isEmailKey,
  unknownVariables,
} from "../domain/email-catalog";
import { EmailSender } from "../domain/email";
import {
  BrandOverrides,
  CopyOverrides,
  EmailConfigStore,
  mergeBrand,
  mergeCopy,
  noOverrides,
} from "../domain/email-config";
import { renderSample } from "../domain/email-samples";

export interface EmailTemplateView {
  key: EmailKey;
  group: EmailDefinition["group"];
  name: string;
  trigger: string;
  canDisable: boolean;
  enabled: boolean;
  /** Text currently used (the admin's edits over the shipped text). */
  copy: EmailCopy;
  /** Text that ships with the API, for the "restore" button. */
  defaults: EmailCopy;
  /** Fields the admin changed. */
  customized: CopyField[];
  variables: EmailDefinition["variables"];
  updatedAt: Date | null;
}

export interface BrandingView {
  storeName: string;
  tagline: string;
  logoUrl: string | null;
  footerNote: string;
  /** What each field falls back to when the admin has not set it. */
  defaults: { storeName: string; tagline: string; footerNote: string };
  customized: (keyof BrandOverrides)[];
}

export interface TemplateUpdate {
  copy?: Partial<Record<CopyField, string | null>>;
  enabled?: boolean;
}

export interface BrandingUpdate {
  storeName?: string | null;
  tagline?: string | null;
  logoUrl?: string | null;
  footerNote?: string | null;
}

const BRAND_LIMITS = { storeName: 60, tagline: 120, footerNote: 200, logoUrl: 500 } as const;

export class EmailAdminService {
  constructor(
    private readonly store: EmailConfigStore,
    private readonly baseBrand: Brand,
    private readonly sender: EmailSender,
    private readonly storage: FileStorage,
    private readonly logoBucket: string,
    /** Shown in previews in place of the `cid:` logo that only exists inside a sent email. */
    private readonly previewLogo: string,
  ) {}

  async list(): Promise<EmailTemplateView[]> {
    const stored = new Map((await this.store.listTemplates()).map((template) => [template.key, template]));
    return EMAIL_DEFINITIONS.map((definition) => this.toView(definition, stored.get(definition.key) ?? null));
  }

  async get(rawKey: string): Promise<EmailTemplateView> {
    const key = this.parseKey(rawKey);
    return this.toView(definitionOf(key), await this.store.getTemplate(key));
  }

  async update(rawKey: string, update: TemplateUpdate): Promise<EmailTemplateView> {
    const key = this.parseKey(rawKey);
    const definition = definitionOf(key);
    const current = await this.store.getTemplate(key);
    const overrides: CopyOverrides = { ...(current?.overrides ?? noOverrides()) };

    if (update.copy) {
      this.validateCopy(definition, update.copy);
      for (const field of COPY_FIELDS) {
        if (field in update.copy) overrides[field] = update.copy[field] ?? null;
      }
    }
    const enabled = update.enabled ?? current?.enabled ?? true;
    if (!enabled && !definition.canDisable) throw new BusinessRuleError("This email cannot be switched off");

    await this.store.saveTemplate(key, overrides, enabled);
    return this.get(key);
  }

  /** Back to the text that ships with the API, and switched on. */
  async reset(rawKey: string): Promise<EmailTemplateView> {
    const key = this.parseKey(rawKey);
    await this.store.deleteTemplate(key);
    return this.get(key);
  }

  /** Renders the email with sample data. `draft` previews edits that are not saved yet. */
  async preview(rawKey: string, draft?: Partial<Record<CopyField, string | null>>): Promise<{ subject: string; html: string }> {
    const { subject, html } = await this.render(rawKey, draft);
    return { subject, html: html.split("cid:valyrio-logo").join(this.previewLogo) };
  }

  /** Sends the sample email to the admin who asks for it, so they see it in a real inbox. */
  async sendTest(rawKey: string, to: string, draft?: Partial<Record<CopyField, string | null>>): Promise<void> {
    const email = await this.render(rawKey, draft);
    try {
      await this.sender.send({ to, ...email, subject: `[Prueba] ${email.subject}` });
    } catch (error) {
      // Almost always a mail setup problem (MAIL_USER / MAIL_PASS): say so instead of a generic 500.
      console.error("[notifications] test email:", error);
      throw new ExternalServiceError("The test email could not be sent. Check the mail account configured for the API.");
    }
  }

  async getBranding(): Promise<BrandingView> {
    const overrides = await this.store.getBrand();
    const brand = mergeBrand(this.baseBrand, overrides);
    return {
      storeName: brand.storeName,
      tagline: brand.tagline,
      logoUrl: overrides.logoUrl,
      footerNote: brand.footerNote ?? this.defaultFooter(brand.storeName),
      defaults: {
        storeName: this.baseBrand.storeName,
        tagline: this.baseBrand.tagline,
        footerNote: this.defaultFooter(this.baseBrand.storeName),
      },
      customized: (Object.keys(overrides) as (keyof BrandOverrides)[]).filter((field) => overrides[field] !== null),
    };
  }

  async updateBranding(update: BrandingUpdate): Promise<BrandingView> {
    const details: ErrorDetail[] = [];
    for (const [field, limit] of Object.entries(BRAND_LIMITS)) {
      const value = update[field as keyof BrandingUpdate];
      if (typeof value === "string" && value.length > limit) details.push({ field, message: `At most ${limit} characters` });
    }
    if (typeof update.logoUrl === "string" && !/^https?:\/\//i.test(update.logoUrl)) {
      details.push({ field: "logoUrl", message: "Must be a public http(s) URL" });
    }
    if (details.length) throw new ValidationError("Invalid branding", details);

    const current = await this.store.getBrand();
    const next: BrandOverrides = { ...current };
    for (const field of Object.keys(BRAND_LIMITS) as (keyof BrandOverrides)[]) {
      if (field in update) next[field] = (update[field] as string | null | undefined)?.trim() || null;
    }
    await this.store.saveBrand(next);
    return this.getBranding();
  }

  /** Stores a new logo and uses it in every email. */
  async uploadLogo(file: UploadedFile): Promise<BrandingView> {
    if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.mimeType)) {
      throw new ValidationError(`Unsupported image type: ${file.mimeType}`);
    }
    const url = await this.storage.upload(this.logoBucket, file);
    return this.updateBranding({ logoUrl: url });
  }

  private async render(rawKey: string, draft?: Partial<Record<CopyField, string | null>>) {
    const key = this.parseKey(rawKey);
    const definition = definitionOf(key);
    const stored = await this.store.getTemplate(key);
    if (draft) this.validateCopy(definition, draft);
    const copy = mergeCopy(key, { ...(stored?.overrides ?? noOverrides()), ...(draft ?? {}) });
    const brand = mergeBrand(this.baseBrand, await this.store.getBrand());
    return renderSample(key, brand, copy);
  }

  private toView(definition: EmailDefinition, stored: { overrides: CopyOverrides; enabled: boolean; updatedAt: Date } | null): EmailTemplateView {
    const overrides = stored?.overrides ?? noOverrides();
    return {
      key: definition.key,
      group: definition.group,
      name: definition.name,
      trigger: definition.trigger,
      canDisable: definition.canDisable,
      enabled: stored?.enabled ?? true,
      copy: mergeCopy(definition.key, overrides),
      defaults: definition.defaults,
      customized: COPY_FIELDS.filter((field) => overrides[field] !== null),
      variables: definition.variables,
      updatedAt: stored?.updatedAt ?? null,
    };
  }

  private parseKey(rawKey: string): EmailKey {
    if (!isEmailKey(rawKey)) throw new NotFoundError("Email template");
    return rawKey;
  }

  /** Rejects text that is too long, empty where it must not be, or uses a variable the email does not offer. */
  private validateCopy(definition: EmailDefinition, copy: Partial<Record<CopyField, string | null>>): void {
    const details: ErrorDetail[] = [];
    for (const field of COPY_FIELDS) {
      const value = copy[field];
      if (value === undefined || value === null) continue;
      if (value.length > COPY_LIMITS[field]) details.push({ field, message: `At most ${COPY_LIMITS[field]} characters` });
      if (REQUIRED_FIELDS.includes(field) && !value.trim()) details.push({ field, message: "Cannot be empty" });
      const unknown = unknownVariables(value, definition.variables);
      if (unknown.length) {
        details.push({ field, message: `Unknown variable: ${unknown.map((name) => `{{${name}}}`).join(", ")}` });
      }
    }
    if (details.length) throw new ValidationError("Invalid email text", details);
  }

  private defaultFooter = (storeName: string): string => this.baseBrand.footerNote ?? `Recibes este correo porque tienes una cuenta en ${storeName}.`;
}
