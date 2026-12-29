import { SettingsRepository } from "../domain/settings.repository";

const DEDICATION_FEE_KEY = "dedication_fee_nio";

export interface StoreSettings {
  /** Córdobas added to an order that carries a dedication card. */
  dedicationFeeNio: number;
}

/** Store-wide values that an admin edits from the panel. The checkout reads them on the server, never from the request. */
export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    /** Used until an admin saves a value. */
    private readonly defaultDedicationFeeNio: number,
  ) {}

  async dedicationFeeNio(): Promise<number> {
    const stored = await this.repository.get(DEDICATION_FEE_KEY);
    const value = stored === null ? NaN : Number(stored);
    return Number.isFinite(value) && value >= 0 ? value : this.defaultDedicationFeeNio;
  }

  async get(): Promise<StoreSettings> {
    return { dedicationFeeNio: await this.dedicationFeeNio() };
  }

  async update(changes: Partial<StoreSettings>): Promise<StoreSettings> {
    if (changes.dedicationFeeNio !== undefined) {
      await this.repository.set(DEDICATION_FEE_KEY, String(changes.dedicationFeeNio));
    }
    return this.get();
  }
}
