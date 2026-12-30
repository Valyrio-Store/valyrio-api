import { describe, expect, it } from "vitest";
import { AdminOrderAlert } from "../src/modules/notifications/application/admin-order-alert";
import { EmailMessage } from "../src/modules/notifications/domain/email";
import { Order } from "../src/modules/orders/domain/order";

const order = { code: "C-100", totalNio: 1520, paymentMethod: "whatsapp" } as unknown as Order;

describe("AdminOrderAlert", () => {
  it("emails every admin who wants order alerts", async () => {
    const sent: EmailMessage[] = [];
    const alert = new AdminOrderAlert(
      { send: async (m) => void sent.push(m) },
      { findOrderAlertRecipients: async () => [{ email: "a@x.com" }, { email: "b@x.com" }] },
    );
    await alert.newOrder(order);
    expect(sent.map((m) => m.to)).toEqual(["a@x.com", "b@x.com"]);
    expect(sent[0].subject).toBe("Nuevo pedido C-100");
    expect(sent[0].text).toContain("C$ 1,520");
  });

  it("sends nothing when no admin is subscribed", async () => {
    const sent: EmailMessage[] = [];
    await new AdminOrderAlert({ send: async (m) => void sent.push(m) }, { findOrderAlertRecipients: async () => [] }).newOrder(order);
    expect(sent).toHaveLength(0);
  });

  it("reports a failed send and keeps going for the other admins", async () => {
    const errors: string[] = [];
    const sent: string[] = [];
    const alert = new AdminOrderAlert(
      {
        send: async (m) => {
          if (m.to === "bad@x.com") throw new Error("smtp down");
          sent.push(m.to);
        },
      },
      { findOrderAlertRecipients: async () => [{ email: "bad@x.com" }, { email: "ok@x.com" }] },
      (context) => errors.push(context),
    );
    await alert.newOrder(order);
    expect(sent).toEqual(["ok@x.com"]);
    expect(errors).toEqual(["admin order alert"]);
  });
});
