import { describe, expect, it } from "vitest";
import { PrismaInvoiceRepository } from "../src/modules/invoices/infrastructure/prisma-invoice.repository";

const num = (value: number) => ({ toNumber: () => value });

const item = (id: number, productId: number, price: number) => ({
  id,
  orderItem: {
    id,
    productId,
    sizeId: 1,
    size: { name: "M" },
    quantity: 1,
    unitPrice: num(price),
    subtotal: num(price),
    product: { name: `Camiseta ${productId}`, description: "", images: [] },
  },
});

/** C$ 1,200 + C$ 900 + C$ 70 of delivery, paid with PayPal at 37: US$ 32.43 + 24.32 + 1.89. */
const record = (label: string, method: "paypal" | "whatsapp", prices: [number, number], total: number) => ({
  id: 1,
  folio: "FACT-2026-000010",
  orderId: 10,
  issuedAt: new Date(),
  customerName: "John Doe",
  address: null,
  phone: null,
  paymentMethod: label,
  total: num(total),
  order: {
    userId: 1,
    paymentMethod: method,
    paypalOrderId: method === "paypal" ? "PP-1" : null,
    currency: method === "paypal" ? "USD" : "NIO",
    totalNio: num(2170),
    exchangeRate: method === "paypal" ? num(37) : null,
    shippingNio: num(70),
    shippingZoneName: "Altamira",
    dedicationMessage: null,
    dedicationNio: num(0),
  },
  items: [item(1, 5, prices[0]), item(2, 6, prices[1])],
});

const repository = (invoice: unknown, lines: unknown[] | null) =>
  new PrismaInvoiceRepository({
    invoice: { findUnique: async () => invoice },
    payment: { findMany: async () => (lines ? [{ paypalOrderId: "PP-1", snapshot: { lines } }] : []) },
  } as never);

const lines = [
  { productId: 5, sizeId: 1, unitPriceNio: 1200, subtotalNio: 1200 },
  { productId: 6, sizeId: 1, unitPriceNio: 900, subtotalNio: 900 },
];

describe("invoice currency", () => {
  // The labels are the ones the PayPal gateway really stores on the invoice.
  it.each(["PayPal", "Tarjeta", "Desconocido"])("shows córdobas for a PayPal order labelled %s", async (label) => {
    const found = await repository(record(label, "paypal", [32.43, 24.32], 58.64), lines).findById(1);
    expect(found!.invoice.items.map((i) => i.subtotal)).toEqual([1200, 900]);
    expect(found!.invoice).toMatchObject({ total: 2170, totalUsd: 58.64, exchangeRate: 37 });
  });

  it("converts with the order's rate when the payment snapshot is missing", async () => {
    const found = await repository(record("PayPal", "paypal", [32.43, 24.32], 58.64), null).findById(1);
    expect(found!.invoice.items.map((i) => i.subtotal)).toEqual([1199.91, 899.84]);
    expect(found!.invoice.total).toBe(2170);
  });

  it("leaves a WhatsApp invoice as it was stored", async () => {
    const found = await repository(record("WhatsApp", "whatsapp", [1200, 900], 2170), null).findById(1);
    expect(found!.invoice.items.map((i) => i.subtotal)).toEqual([1200, 900]);
    expect(found!.invoice).toMatchObject({ total: 2170, totalUsd: null, exchangeRate: null });
  });
});
