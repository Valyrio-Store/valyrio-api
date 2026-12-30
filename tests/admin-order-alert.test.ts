import { describe, expect, it } from "vitest";
import { AdminOrderAlert } from "../src/modules/notifications/application/admin-order-alert";
import { Brand } from "../src/modules/notifications/domain/brand";
import { EmailMessage } from "../src/modules/notifications/domain/email";
import { EmailConfig, staticEmailConfig } from "../src/modules/notifications/domain/email-config";
import { Order } from "../src/modules/orders/domain/order";

const brand: Brand = {
  storeName: "Valyrio",
  tagline: "t",
  frontendUrl: "https://v.example.com",
  logoSrc: "cid:valyrio-logo",
  instagramHandle: "v",
  whatsappNumber: "50581450473",
  address: "Calle 1",
  city: "Managua",
  freeShippingFrom: 1500,
};
const order = { code: "VAL-100", totalNio: 1520, paymentMethod: "whatsapp" } as unknown as Order;
const admins = (...emails: string[]) => ({ findAdminRecipients: async () => emails.map((email) => ({ email })) });

/** The Correos page can switch the email off; this stands in for that setting. */
const configWith = (enabled: boolean): EmailConfig => ({
  ...staticEmailConfig(brand),
  copy: async (key) => ({ ...(await staticEmailConfig(brand).copy(key)), enabled }),
});

describe("AdminOrderAlert", () => {
  it("emails every active admin with the order code and total", async () => {
    const sent: EmailMessage[] = [];
    const alert = new AdminOrderAlert({ send: async (m) => void sent.push(m) }, configWith(true), admins("a@x.com", "b@x.com"));
    await alert.newOrder(order);
    expect(sent.map((m) => m.to)).toEqual(["a@x.com", "b@x.com"]);
    expect(sent[0].subject).toBe("Nuevo pedido VAL-100");
    expect(sent[0].text).toContain("C$ 1,520");
  });

  it("sends nothing when the admin switched the email off on the Correos page", async () => {
    const sent: EmailMessage[] = [];
    await new AdminOrderAlert({ send: async (m) => void sent.push(m) }, configWith(false), admins("a@x.com")).newOrder(order);
    expect(sent).toHaveLength(0);
  });

  it("sends nothing when there are no active admins", async () => {
    const sent: EmailMessage[] = [];
    await new AdminOrderAlert({ send: async (m) => void sent.push(m) }, configWith(true), admins()).newOrder(order);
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
      configWith(true),
      admins("bad@x.com", "ok@x.com"),
      (context) => errors.push(context),
    );
    await alert.newOrder(order);
    expect(sent).toEqual(["ok@x.com"]);
    expect(errors).toEqual(["admin order alert"]);
  });
});
