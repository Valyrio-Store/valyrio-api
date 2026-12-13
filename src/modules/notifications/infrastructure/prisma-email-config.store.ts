import { PrismaClient } from "@prisma/client";
import { COPY_FIELDS, EmailKey, isEmailKey } from "../domain/email-catalog";
import { BrandOverrides, CopyOverrides, EmailConfigStore, StoredTemplate, noBrandOverrides, noOverrides } from "../domain/email-config";

type TemplateRow = Awaited<ReturnType<PrismaClient["emailTemplate"]["findUniqueOrThrow"]>>;

const toStored = (row: TemplateRow): StoredTemplate => ({
  key: row.key as EmailKey,
  overrides: Object.fromEntries(COPY_FIELDS.map((field) => [field, row[field]])) as CopyOverrides,
  enabled: row.enabled,
  updatedAt: row.updatedAt,
});

export class PrismaEmailConfigStore implements EmailConfigStore {
  constructor(private readonly prisma: PrismaClient) {}

  async listTemplates(): Promise<StoredTemplate[]> {
    const rows = await this.prisma.emailTemplate.findMany();
    // A key that no longer exists in the catalog (removed in a later version) is ignored.
    return rows.filter((row) => isEmailKey(row.key)).map(toStored);
  }

  async getTemplate(key: EmailKey): Promise<StoredTemplate | null> {
    const row = await this.prisma.emailTemplate.findUnique({ where: { key } });
    return row ? toStored(row) : null;
  }

  async saveTemplate(key: EmailKey, overrides: CopyOverrides, enabled: boolean): Promise<StoredTemplate> {
    const data = { ...overrides, enabled };
    return toStored(await this.prisma.emailTemplate.upsert({ where: { key }, create: { key, ...data }, update: data }));
  }

  async deleteTemplate(key: EmailKey): Promise<void> {
    await this.prisma.emailTemplate.deleteMany({ where: { key } });
  }

  async getBrand(): Promise<BrandOverrides> {
    const row = await this.prisma.emailSettings.findUnique({ where: { id: 1 } });
    return row ? { storeName: row.storeName, tagline: row.tagline, logoUrl: row.logoUrl, footerNote: row.footerNote } : noBrandOverrides();
  }

  async saveBrand(overrides: BrandOverrides): Promise<BrandOverrides> {
    await this.prisma.emailSettings.upsert({ where: { id: 1 }, create: { id: 1, ...overrides }, update: overrides });
    return overrides;
  }
}

export { noOverrides };
