import nodemailer, { Transporter } from "nodemailer";
import { EmailMessage, EmailSender } from "../domain/email";

interface SmtpConfig {
  user: string;
  pass: string;
  fromName: string;
}

export class NodemailerEmailSender implements EmailSender {
  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: config.user, pass: config.pass },
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: `"${this.config.fromName}" <${this.config.user}>`,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  }
}
