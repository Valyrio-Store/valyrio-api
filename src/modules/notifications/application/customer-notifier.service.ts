import { CartLine } from "../../cart/domain/cart";
import { Order } from "../../orders/domain/order";
import { Brand } from "../domain/brand";
import { CustomerNotifier } from "../domain/customer-notifier";
import { EmailSender } from "../domain/email";
import { EmailItem, abandonedCartEmail, cartItemEmail, orderPlacedEmail, orderStatusEmail, welcomeEmail } from "../domain/email-templates";
import { EmailCopy, EmailKey } from "../domain/email-catalog";
import { EmailConfig, staticEmailConfig } from "../domain/email-config";
import { AbandonedCartSource } from "../domain/abandoned-cart";
import { AdminOrderAlert } from "./admin-order-alert";

export interface RecipientLookup {
  findRecipient(userId: number): Promise<{ email: string; firstName: string } | null>;
}

/** Statuses a customer is told about. `pending_payment` is not: the WhatsApp message already says it. */
const ANNOUNCED = new Set(["confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"]);

/** A fixed brand (tests, simple setups) or a configuration the admin can change at any time. */
const toConfig = (source: Brand | EmailConfig): EmailConfig => ("storeName" in source ? staticEmailConfig(source) : source);

export class EmailCustomerNotifier implements CustomerNotifier {
  private readonly config: EmailConfig;

  constructor(
    private readonly sender: EmailSender,
    config: Brand | EmailConfig,
    private readonly recipients: RecipientLookup,
    private readonly onError: (context: string, error: unknown) => void = (context, error) =>
      console.error(`[notifications] ${context}:`, error),
    /** Optional: emails the admins about each new order. */
    private readonly adminAlert?: AdminOrderAlert,
  ) {
    this.config = toConfig(config);
  }

  async welcome(userId: number): Promise<void> {
    await this.deliver("welcome", "welcome", userId, (recipient, brand, copy) => welcomeEmail(brand, recipient, copy));
  }

  async cartItemAdded(userId: number, item: { name: string; size: string | null; quantity: number; amount: number; imageUrl: string | null }): Promise<void> {
    await this.deliver("cart item", "cart_item", userId, (recipient, brand, copy) => cartItemEmail(brand, recipient, item, copy));
  }

  async orderPlaced(order: Order, whatsappUrl: string | null): Promise<void> {
    void this.adminAlert?.newOrder(order);
    await this.deliver(
      "order placed",
      order.paymentMethod === "paypal" ? "order_placed_paypal" : "order_placed_whatsapp",
      order.customer.id,
      (recipient, brand, copy) =>
      orderPlacedEmail(brand, {
        recipient,
        code: order.code,
        orderId: order.id,
        paymentMethod: order.paymentMethod,
        total: order.totalNio,
        totalUsd: order.paymentMethod === "paypal" ? order.total : undefined,
        exchangeRate: order.exchangeRate ?? undefined,
        items: toEmailItems(order),
        delivery: order.delivery,
        whatsappUrl,
      }, copy),
    );
  }

  async orderStatusChanged(order: Order): Promise<void> {
    if (!ANNOUNCED.has(order.status)) return;
    await this.deliver(
      "order status",
      `order_${order.status}` as EmailKey,
      order.customer.id,
      (recipient, brand, copy) =>
      orderStatusEmail(brand, {
        recipient,
        code: order.code,
        orderId: order.id,
        status: order.status as "confirmed" | "preparing" | "out_for_delivery" | "delivered" | "cancelled",
        courier: order.courier,
        delivery: order.delivery,
        refundPending: order.refundPending,
      }, copy),
    );
  }

  /** Looks up the recipient, renders and sends. Errors are reported, never thrown. */
  private async deliver(
    kind: string,
    key: EmailKey,
    userId: number,
    render: (recipient: { firstName: string }, brand: Brand, copy: EmailCopy) => { subject: string; html: string; text: string },
  ): Promise<void> {
    try {
      const { copy, enabled } = await this.config.copy(key);
      // The admin switched this email off.
      if (!enabled) return;
      const recipient = await this.recipients.findRecipient(userId);
      if (!recipient) return;
      const email = render({ firstName: recipient.firstName }, await this.config.brand(), copy);
      await this.sender.send({ to: recipient.email, ...email });
    } catch (error) {
      this.onError(kind, error);
    }
  }
}

/**
 * Items are shown in córdobas. PayPal orders store item amounts in dollars, so they
 * are converted with the same ratio the reports use (totalNio / total).
 */
const toEmailItems = (order: Order): EmailItem[] => {
  const ratio = order.total > 0 ? order.totalNio / order.total : 1;
  return order.items.map((item) => ({
    name: item.productName,
    size: item.size,
    quantity: item.quantity,
    amount: Math.round(item.subtotal * ratio * 100) / 100,
    imageUrl: item.imageUrl,
  }));
};

/** Used by the cart service: the line as it looks in the cart. */
export const cartLineToEmailItem = (line: CartLine): EmailItem => ({
  name: line.name,
  size: line.size?.name ?? null,
  quantity: line.quantity,
  amount: line.lineTotal,
  imageUrl: line.imageUrl,
});

export class AbandonedCartReminders {
  private readonly config: EmailConfig;

  constructor(
    private readonly source: AbandonedCartSource,
    private readonly sender: EmailSender,
    config: Brand | EmailConfig,
    private readonly onError: (context: string, error: unknown) => void = (context, error) =>
      console.error(`[notifications] ${context}:`, error),
  ) {
    this.config = toConfig(config);
  }

  /**
   * Sends one reminder per abandoned cart. A cart is marked only after its mail went out,
   * so a failed send is picked up by the next run.
   */
  async run(now: Date, inactiveSince: Date, limit = 200): Promise<{ sent: number; failed: number }> {
    const { copy, enabled } = await this.config.copy("abandoned_cart");
    // Switched off by the admin: nothing is sent and the carts stay unmarked.
    if (!enabled) return { sent: 0, failed: 0 };
    const brand = await this.config.brand();
    const carts = await this.source.findAbandoned(inactiveSince, limit);
    let sent = 0;
    let failed = 0;
    for (const cart of carts) {
      try {
        const email = abandonedCartEmail(brand, {
          recipient: cart.recipient,
          items: cart.items,
          total: cart.total,
        }, copy);
        await this.sender.send({ to: cart.recipient.email, ...email });
        await this.source.markReminded(cart.cartId, now);
        sent += 1;
      } catch (error) {
        failed += 1;
        this.onError(`abandoned cart ${cart.cartId}`, error);
      }
    }
    return { sent, failed };
  }
}
