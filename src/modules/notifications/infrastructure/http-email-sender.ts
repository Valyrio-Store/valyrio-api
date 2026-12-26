import { BUNDLED_LOGO } from "../domain/brand";
import { EmailMessage, EmailSender } from "../domain/email";

export type HttpEmailProvider = "resend" | "brevo";

interface HttpEmailConfig {
  provider: HttpEmailProvider;
  apiKey: string;
  /** Address the mail is sent from. Providers only accept one they have verified. */
  fromAddress: string;
  fromName: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * The bundled logo travels as a `cid:` attachment over SMTP. Email APIs do not share that mechanism, so the
 * `<img>` is dropped; set STORE_LOGO_URL to a public image and it is used as a normal remote image instead.
 */
const dropBundledLogo = (html: string): string =>
  html.replace(new RegExp(`<img[^>]*${BUNDLED_LOGO}[^>]*>`, "gi"), "");

/** Sends email through a provider's HTTPS API, which works on hosts that block outbound SMTP. */
export class HttpEmailSender implements EmailSender {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly config: HttpEmailConfig) {
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async send(message: EmailMessage): Promise<void> {
    const { url, headers, body } = this.request({ ...message, html: dropBundledLogo(message.html) });
    const response = await this.fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.config.timeoutMs ?? 15_000),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      throw new Error(`${this.config.provider} rejected the email (${response.status}): ${detail}`);
    }
  }

  private request(m: EmailMessage): { url: string; headers: Record<string, string>; body: unknown } {
    const { provider, apiKey, fromAddress, fromName } = this.config;
    if (provider === "resend") {
      return {
        url: "https://api.resend.com/emails",
        headers: { authorization: `Bearer ${apiKey}` },
        body: { from: `${fromName} <${fromAddress}>`, to: [m.to], subject: m.subject, html: m.html, text: m.text },
      };
    }
    return {
      url: "https://api.brevo.com/v3/smtp/email",
      headers: { "api-key": apiKey },
      body: {
        sender: { name: fromName, email: fromAddress },
        to: [{ email: m.to }],
        subject: m.subject,
        htmlContent: m.html,
        textContent: m.text,
      },
    };
  }
}
