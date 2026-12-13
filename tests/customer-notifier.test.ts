import { describe, expect, it, vi } from "vitest";
import { EmailCustomerNotifier, AbandonedCartReminders } from "../src/modules/notifications/application/customer-notifier.service";
import { Brand } from "../src/modules/notifications/domain/brand";
import { EmailMessage, EmailSender } from "../src/modules/notifications/domain/email";
import { AbandonedCart, AbandonedCartSource } from "../src/modules/notifications/domain/abandoned-cart";
import { Order } from "../src/modules/orders/domain/order";

const brand: Brand = {
  storeName: "V",
  tagline: "t",
  frontendUrl: "https://v.example.com",
  logoSrc: "cid:valyrio-logo",
  instagramHandle: "v",
  whatsappNumber: "50581450473",
  address: "Calle 1",
  city: "Managua",
  freeShippingFrom: 1500,
};

class RecordingSender implements EmailSender {
  sent: EmailMessage[] = [];
  failWith: Error | null = null;
  async send(message: EmailMessage) {
    if (this.failWith) throw this.failWith;
    this.sent.push(message);
  }
}

const people = new Map([[1, { email: "ana@example.com", firstName: "Ana" }]]);
const lookup = { findRecipient: async (id: number) => people.get(id) ?? null };

const order = (overrides: Partial<Order> = {}): Order =>
  ({
    id: 7,
    code: "VAL-000007",
    status: "confirmed",
    paymentMethod: "whatsapp",
    total: 1000,
    currency: "NIO",
    totalNio: 1000,
    refundPending: false,
    courier: null,
    customer: { id: 1, name: "Ana", email: "ana@example.com" },
    delivery: { address: "Km 8", phone: "88887777", notes: null },
    items: [{ id: 1, productId: 1, productName: "Anillo", size: "M", quantity: 2, unitPrice: 500, subtotal: 1000, imageUrl: null }],
    ...overrides,
  }) as unknown as Order;

describe("EmailCustomerNotifier", () => {
  it("sends the welcome email to the account's address", async () => {
    const sender = new RecordingSender();
    await new EmailCustomerNotifier(sender, brand, lookup).welcome(1);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]).toMatchObject({ to: "ana@example.com", subject: expect.stringContaining("descubre más") });
  });

  it("never throws when the mail server fails, and reports the error", async () => {
    const sender = new RecordingSender();
    sender.failWith = new Error("SMTP down");
    const onError = vi.fn();
    const notifier = new EmailCustomerNotifier(sender, brand, lookup, onError);
    await expect(notifier.welcome(1)).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledWith("welcome", expect.any(Error));
  });

  it("does nothing for inactive or unknown accounts", async () => {
    const sender = new RecordingSender();
    await new EmailCustomerNotifier(sender, brand, lookup).welcome(999);
    expect(sender.sent).toHaveLength(0);
  });

  it("does not announce the pending-payment state", async () => {
    const sender = new RecordingSender();
    await new EmailCustomerNotifier(sender, brand, lookup).orderStatusChanged(order({ status: "pending_payment" }));
    expect(sender.sent).toHaveLength(0);
  });

  it("announces each later status", async () => {
    const sender = new RecordingSender();
    await new EmailCustomerNotifier(sender, brand, lookup).orderStatusChanged(order({ status: "out_for_delivery" }));
    expect(sender.sent[0].subject).toContain("va en camino");
  });

  it("shows PayPal item amounts in córdobas, not dollars", async () => {
    const sender = new RecordingSender();
    // Paid with PayPal: the item subtotal is USD 10, the order total is C$ 365 (rate 36.5).
    const paypal = order({
      paymentMethod: "paypal",
      status: "confirmed",
      total: 10,
      totalNio: 365,
      items: [{ id: 1, productId: 1, productName: "Anillo", size: null, quantity: 1, unitPrice: 10, subtotal: 10, imageUrl: null }] as Order["items"],
    });
    await new EmailCustomerNotifier(sender, brand, lookup).orderPlaced(paypal, null);
    expect(sender.sent[0].html).toContain("C$ 365.00");
    expect(sender.sent[0].html).not.toContain("USD");
  });
});

class FakeCartSource implements AbandonedCartSource {
  reminded: { cartId: number; at: Date }[] = [];
  constructor(private readonly carts: AbandonedCart[]) {}
  async findAbandoned() {
    return this.carts;
  }
  async markReminded(cartId: number, at: Date) {
    this.reminded.push({ cartId, at });
  }
}

const cart = (cartId: number, email: string): AbandonedCart => ({
  cartId,
  recipient: { email, firstName: "Ana" },
  items: [{ name: "Anillo", size: null, quantity: 1, amount: 500, imageUrl: null }],
  total: 500,
});

describe("AbandonedCartReminders", () => {
  const now = new Date("2026-12-20T16:00:00Z");
  const since = new Date("2026-12-17T16:00:00Z");

  it("sends one reminder per cart and marks each one", async () => {
    const source = new FakeCartSource([cart(1, "a@x.com"), cart(2, "b@x.com")]);
    const sender = new RecordingSender();
    const result = await new AbandonedCartReminders(source, sender, brand).run(now, since);
    expect(result).toEqual({ sent: 2, failed: 0 });
    expect(sender.sent.map((m) => m.to)).toEqual(["a@x.com", "b@x.com"]);
    expect(source.reminded.map((r) => r.cartId)).toEqual([1, 2]);
  });

  it("leaves a cart unmarked when its mail fails, so the next run retries it", async () => {
    const source = new FakeCartSource([cart(1, "a@x.com"), cart(2, "b@x.com")]);
    const sender = new RecordingSender();
    const failing: EmailSender = {
      send: async (message) => {
        if (message.to === "a@x.com") throw new Error("bounced");
        return sender.send(message);
      },
    };
    const onError = vi.fn();
    const result = await new AbandonedCartReminders(source, failing, brand, onError).run(now, since);
    expect(result).toEqual({ sent: 1, failed: 1 });
    expect(source.reminded.map((r) => r.cartId)).toEqual([2]);
    expect(onError).toHaveBeenCalled();
  });
});
