import { PasswordResetMailer } from "../../auth/application/ports";
import { Brand } from "../domain/brand";
import { EmailConfig, staticEmailConfig } from "../domain/email-config";
import { EmailSender } from "../domain/email";
import { passwordResetEmail } from "../domain/email-templates";

/** Sends the password recovery link with the same design as every other store email. */
export class TemplatedPasswordResetMailer implements PasswordResetMailer {
  private readonly config: EmailConfig;

  constructor(
    private readonly sender: EmailSender,
    config: Brand | EmailConfig,
  ) {
    this.config = "storeName" in config ? staticEmailConfig(config) : config;
  }

  async sendResetLink(to: string, token: string): Promise<void> {
    // The recovery email is always sent: its text can be edited, but it cannot be switched off.
    const [brand, { copy }] = await Promise.all([this.config.brand(), this.config.copy("password_reset")]);
    const resetUrl = `${brand.frontendUrl.replace(/\/$/, "")}/reset-password/${token}`;
    await this.sender.send({ to, ...passwordResetEmail(brand, resetUrl, copy) });
  }
}
