import fs from "node:fs";
import path from "node:path";
import nodemailer, { Transporter } from "nodemailer";
import { BUNDLED_LOGO } from "../domain/brand";
import { EmailMessage, EmailSender } from "../domain/email";

interface SmtpConfig {
  user: string;
  pass: string;
  fromName: string;
}

/** The logo that ships with the API (repo root `assets/`, same place in `src` and in the build). */
const LOGO_FILE = path.resolve(__dirname, "../../../../assets/email/logo.png");

export class NodemailerEmailSender implements EmailSender {
  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: config.user, pass: config.pass },
      // Fail fast when the host blocks outbound SMTP instead of keeping sockets open for minutes.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    if (!fs.existsSync(LOGO_FILE)) console.warn(`[notifications] logo not found at ${LOGO_FILE}: emails will go without it`);
  }

  async send(message: EmailMessage): Promise<void> {
    // The logo travels inside the email, so it shows even when the client blocks remote images.
    const usesBundledLogo = message.html.includes(BUNDLED_LOGO) && fs.existsSync(LOGO_FILE);
    await this.transporter.sendMail({
      from: `"${this.config.fromName}" <${this.config.user}>`,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      attachments: usesBundledLogo
        ? [{ filename: "valyrio.png", path: LOGO_FILE, cid: BUNDLED_LOGO.replace("cid:", ""), contentDisposition: "inline" }]
        : [],
    });
  }
}
