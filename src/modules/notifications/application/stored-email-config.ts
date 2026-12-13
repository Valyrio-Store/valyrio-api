import { Brand } from "../domain/brand";
import { EmailKey } from "../domain/email-catalog";
import { EmailConfig, EmailConfigStore, mergeBrand, mergeCopy, noOverrides } from "../domain/email-config";

/** The configuration the senders use: shipped text and brand, with the admin's edits on top. */
export class StoredEmailConfig implements EmailConfig {
  constructor(
    private readonly store: EmailConfigStore,
    private readonly baseBrand: Brand,
    private readonly onError: (context: string, error: unknown) => void = (context, error) =>
      console.error(`[notifications] ${context}:`, error),
  ) {}

  async brand(): Promise<Brand> {
    try {
      return mergeBrand(this.baseBrand, await this.store.getBrand());
    } catch (error) {
      // A database hiccup must not stop an email: fall back to the configured brand.
      this.onError("email brand", error);
      return this.baseBrand;
    }
  }

  async copy(key: EmailKey) {
    try {
      const stored = await this.store.getTemplate(key);
      return { copy: mergeCopy(key, stored?.overrides ?? noOverrides()), enabled: stored?.enabled ?? true };
    } catch (error) {
      this.onError(`email copy ${key}`, error);
      return { copy: mergeCopy(key, noOverrides()), enabled: true };
    }
  }
}
