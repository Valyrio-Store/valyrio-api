import { SettingsRepository } from "../domain/settings.repository";

const DEDICATION_FEE_KEY = "dedication_fee_nio";
const PAYPAL_ENABLED_KEY = "paypal_enabled";
const EXCHANGE_RATE_KEY = "exchange_rate_nio_per_usd";

export interface StoreSettings {
  /** Córdobas added to an order that carries a dedication card. */
  dedicationFeeNio: number;
  /** Whether customers can pay with PayPal. Off until an admin turns it on. */
  paypalEnabled: boolean;
  /** Córdobas per US dollar, used to price PayPal orders. */
  exchangeRateNio: number;
}

/** Store-wide values that an admin edits from the panel. The checkout reads them on the server, never from the request. */
export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    /** Used until an admin saves a value. */
    private readonly defaultDedicationFeeNio: number,
    /** Used until an admin saves a rate. */
    private readonly defaultExchangeRateNio: number = 37,
  ) {}

  /** The rate the store uses today. The admin can change it when the dollar moves. */
  async exchangeRateNio(): Promise<number> {
    const stored = await this.repository.get(EXCHANGE_RATE_KEY);
    const value = stored === null ? NaN : Number(stored);
    return Number.isFinite(value) && value > 0 ? value : this.defaultExchangeRateNio;
  }

  async dedicationFeeNio(): Promise<number> {
    const stored = await this.repository.get(DEDICATION_FEE_KEY);
    const value = stored === null ? NaN : Number(stored);
    return Number.isFinite(value) && value >= 0 ? value : this.defaultDedicationFeeNio;
  }

  async paypalEnabled(): Promise<boolean> {
    return (await this.repository.get(PAYPAL_ENABLED_KEY)) === "true";
  }

  async get(): Promise<StoreSettings> {
    return {
      dedicationFeeNio: await this.dedicationFeeNio(),
      paypalEnabled: await this.paypalEnabled(),
      exchangeRateNio: await this.exchangeRateNio(),
    };
  }

  async update(changes: Partial<StoreSettings>): Promise<StoreSettings> {
    if (changes.dedicationFeeNio !== undefined) {
      await this.repository.set(DEDICATION_FEE_KEY, String(changes.dedicationFeeNio));
    }
    if (changes.exchangeRateNio !== undefined) {
      await this.repository.set(EXCHANGE_RATE_KEY, String(changes.exchangeRateNio));
    }
    if (changes.paypalEnabled !== undefined) {
      await this.repository.set(PAYPAL_ENABLED_KEY, String(changes.paypalEnabled));
    }
    return this.get();
  }
}
