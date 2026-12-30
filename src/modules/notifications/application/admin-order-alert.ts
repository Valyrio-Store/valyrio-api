import { Order } from "../../orders/domain/order";
import { EmailSender } from "../domain/email";
import { EmailConfig } from "../domain/email-config";
import { adminNewOrderEmail } from "../domain/email-templates";

export interface AdminAlertRecipients {
  /** Every active admin: the Correos page decides whether the email is sent at all. */
  findAdminRecipients(): Promise<{ email: string }[]>;
}

const money = (amount: number): string => `C$ ${amount.toLocaleString("es-NI")}`;

/** Tells the admins that a new order has come in. Failures are reported, never thrown to the customer. */
export class AdminOrderAlert {
  constructor(
    private readonly sender: EmailSender,
    private readonly config: EmailConfig,
    private readonly admins: AdminAlertRecipients,
    private readonly onError: (context: string, error: unknown) => void = (context, error) =>
      console.error(`[notifications] ${context}:`, error),
  ) {}

  async newOrder(order: Order): Promise<void> {
    try {
      const { copy, enabled } = await this.config.copy("admin_new_order");
      // The admin switched this email off on the Correos page.
      if (!enabled) return;
      const recipients = await this.admins.findAdminRecipients();
      if (recipients.length === 0) return;
      const brand = await this.config.brand();
      const email = adminNewOrderEmail(
        brand,
        {
          code: order.code,
          total: money(order.totalNio),
          paymentLabel: order.paymentMethod === "paypal" ? "PayPal (ya pagado)" : "WhatsApp (pago pendiente)",
        },
        copy,
      );
      await Promise.all(
        recipients.map((recipient) =>
          this.sender.send({ to: recipient.email, ...email }).catch((error) => this.onError("admin order alert", error)),
        ),
      );
    } catch (error) {
      this.onError("admin order alert", error);
    }
  }
}
