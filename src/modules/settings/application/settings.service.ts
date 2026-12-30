import { SettingsRepository } from "../domain/settings.repository";

const DEDICATION_FEE_KEY = "dedication_fee_nio";
const PAYPAL_ENABLED_KEY = "paypal_enabled";

export interface StoreSettings {
  /** Córdobas added to an order that carries a dedication card. */
  dedicationFeeNio: number;
  /** Whether customers can pay with PayPal. Off until an admin turns it on. */
  paypalEnabled: boolean;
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

  async paypalEnabled(): Promise<boolean> {
    return (await this.repository.get(PAYPAL_ENABLED_KEY)) === "true";
  }

  async get(): Promise<StoreSettings> {
    return { dedicationFeeNio: await this.dedicationFeeNio(), paypalEnabled: await this.paypalEnabled() };
  }

  async update(changes: Partial<StoreSettings>): Promise<StoreSettings> {
    if (changes.dedicationFeeNio !== undefined) {
      await this.repository.set(DEDICATION_FEE_KEY, String(changes.dedicationFeeNio));
    }
    if (changes.paypalEnabled !== undefined) {
      await this.repository.set(PAYPAL_ENABLED_KEY, String(changes.paypalEnabled));
    }
    return this.get();
  }
}
