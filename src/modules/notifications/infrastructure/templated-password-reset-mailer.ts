import { PasswordResetMailer } from "../../auth/application/ports";
import { Brand } from "../domain/brand";
import { EmailSender } from "../domain/email";
import { passwordResetEmail } from "../domain/email-templates";

/** Sends the password recovery link with the same design as every other store email. */
export class TemplatedPasswordResetMailer implements PasswordResetMailer {
  constructor(
    private readonly sender: EmailSender,
    private readonly brand: Brand,
  ) {}

  async sendResetLink(to: string, token: string): Promise<void> {
    const resetUrl = `${this.brand.frontendUrl.replace(/\/$/, "")}/reset-password/${token}`;
    await this.sender.send({ to, ...passwordResetEmail(this.brand, resetUrl) });
  }
}
