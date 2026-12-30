import { Order } from "../../orders/domain/order";
import { EmailSender } from "../domain/email";

export interface AdminAlertRecipients {
  /** Active admins who asked for an email on each new order. */
  findOrderAlertRecipients(): Promise<{ email: string }[]>;
}

/** Tells the admins that a new order has come in. Failures are reported, never thrown to the customer. */
export class AdminOrderAlert {
  constructor(
    private readonly sender: EmailSender,
    private readonly admins: AdminAlertRecipients,
    private readonly onError: (context: string, error: unknown) => void = (context, error) =>
      console.error(`[notifications] ${context}:`, error),
  ) {}

  async newOrder(order: Order): Promise<void> {
    try {
      const recipients = await this.admins.findOrderAlertRecipients();
      const subject = `Nuevo pedido ${order.code}`;
      const payment = order.paymentMethod === "paypal" ? "PayPal (ya pagado)" : "WhatsApp (pago pendiente)";
      const text = [
        `Llegó un pedido nuevo: ${order.code}`,
        `Total: C$ ${order.totalNio.toLocaleString("es-NI")}`,
        `Pago: ${payment}`,
        "Revísalo en el panel de administración.",
      ].join("\n");
      const html = `<p>${text.split("\n").join("<br>")}</p>`;
      await Promise.all(
        recipients.map((recipient) =>
          this.sender.send({ to: recipient.email, subject, text, html }).catch((error) => this.onError("admin order alert", error)),
        ),
      );
    } catch (error) {
      this.onError("admin order alert", error);
    }
  }
}
