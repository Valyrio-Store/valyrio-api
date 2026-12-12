import path from "node:path";
import nodemailer, { Transporter } from "nodemailer";
import { PasswordResetMailer } from "../application/ports";

interface MailerConfig {
  user: string;
  pass: string;
  fromName: string;
  frontendUrl: string;
}

const LOGO_PATH = path.join(process.cwd(), "assets/logo2.png");

export class NodemailerPasswordResetMailer implements PasswordResetMailer {
  private readonly transporter: Transporter;

  constructor(private readonly config: MailerConfig) {
    this.transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: config.user, pass: config.pass },
    });
  }

  async sendResetLink(to: string, token: string): Promise<void> {
    const resetLink = `${this.config.frontendUrl}/reset-password/${token}`;
    await this.transporter.sendMail({
      from: `"${this.config.fromName}" <${this.config.user}>`,
      to,
      subject: "Recuperación de contraseña",
      html: resetEmailHtml(resetLink),
      attachments: [{ filename: "logo.png", path: LOGO_PATH, cid: "logo" }],
    });
  }
}

const resetEmailHtml = (resetLink: string): string => `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border-radius: 10px; background-color: white; color: #333;">
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="cid:logo" alt="Logo" style="width: 120px;" />
    </div>
    <h2 style="text-align: center;">Recuperar tu contraseña</h2>
    <p>Hola,</p>
    <p>Hemos recibido una solicitud para restablecer tu contraseña. Si no fuiste tú, puedes ignorar este correo.</p>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${resetLink}" style="background-color: #000; color: #fff; padding: 12px 20px; text-decoration: none; border-radius: 5px;">
        Cambiar contraseña
      </a>
    </div>
    <p>Este enlace expira en una hora.</p>
    <p style="font-size: 12px; color: #666;">Si tienes problemas, copia y pega este enlace en tu navegador:</p>
    <p style="font-size: 12px; color: #666;">${resetLink}</p>
  </div>
`;
