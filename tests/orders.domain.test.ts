import { describe, expect, it } from "vitest";
import { orderCode, OrderStatus, ORDER_STATUSES } from "../src/modules/orders/domain/order";
import { allowedTransitions, canTransition } from "../src/modules/orders/domain/order-status";
import { buildWhatsAppMessage, buildWhatsAppUrl } from "../src/modules/orders/domain/whatsapp-message";

describe("order status flow", () => {
  it("only moves forward", () => {
    expect(allowedTransitions("confirmed")).toEqual(["preparing", "out_for_delivery", "delivered", "cancelled"]);
    expect(allowedTransitions("preparing")).toEqual(["out_for_delivery", "delivered", "cancelled"]);
    expect(allowedTransitions("out_for_delivery")).toEqual(["delivered", "cancelled"]);
  });

  it("makes an unpaid order get confirmed before anything else", () => {
    expect(allowedTransitions("pending_payment")).toEqual(["confirmed", "cancelled"]);
    expect(canTransition("pending_payment", "out_for_delivery")).toBe(false);
  });

  it("treats delivered and cancelled as final", () => {
    expect(allowedTransitions("delivered")).toEqual([]);
    expect(allowedTransitions("cancelled")).toEqual([]);
  });

  it("never lets an order go back or stay in place", () => {
    for (const from of ORDER_STATUSES) {
      expect(canTransition(from, from)).toBe(false);
      for (const to of ORDER_STATUSES as OrderStatus[]) {
        if (canTransition(from, to)) {
          expect(ORDER_STATUSES.indexOf(to) > ORDER_STATUSES.indexOf(from) || to === "cancelled").toBe(true);
        }
      }
    }
  });
});

describe("order code", () => {
  it("pads the id", () => {
    expect(orderCode(42)).toBe("VAL-000042");
  });
});

describe("WhatsApp message", () => {
  const message = buildWhatsAppMessage({
    storeName: "Valyrio Plus",
    code: "VAL-000042",
    items: [
      { productName: "Anillo", size: "M", quantity: 2, subtotal: 730 },
      { productName: "Reloj", size: null, quantity: 1, subtotal: 1200 },
    ],
    total: 1930,
    currency: "NIO",
    delivery: { address: "Km 8 Carretera Norte", phone: "88887777", notes: null },
  });

  it("lists the items, total and delivery data", () => {
    expect(message).toContain("pedido VAL-000042");
    expect(message).toContain("• 2 x Anillo (M) — C$ 730.00");
    expect(message).toContain("• 1 x Reloj — C$ 1,200.00");
    expect(message).toContain("Total: C$ 1,930.00");
    expect(message).toContain("Entrega: Km 8 Carretera Norte");
    expect(message).toContain("Teléfono: 88887777");
    expect(message).not.toContain("Notas");
  });

  it("builds a wa.me link with the text encoded", () => {
    const url = buildWhatsAppUrl("50588887777", message);
    expect(url.startsWith("https://wa.me/50588887777?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1])).toBe(message);
  });
});
