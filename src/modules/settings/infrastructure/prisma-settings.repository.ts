import { PrismaClient } from "@prisma/client";
import { SettingsRepository } from "../domain/settings.repository";

export class PrismaSettingsRepository implements SettingsRepository {
  constructor(private readonly db: PrismaClient) {}

  async get(key: string): Promise<string | null> {
    const row = await this.db.storeSetting.findUnique({ where: { key } });
    return row?.value ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    await this.db.storeSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}
