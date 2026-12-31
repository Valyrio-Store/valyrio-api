import { describe, expect, it } from "vitest";
import { PrismaOrderRepository } from "../src/modules/orders/infrastructure/prisma-order.repository";

const num = (value: number) => ({ toNumber: () => value });
const user = { id: 1, email: "a@x.com", profile: null };

const line = (id: number, productId: number, price: number) => ({
  id,
  productId,
  sizeId: 1,
  size: { name: "M" },
  quantity: 1,
  unitPrice: num(price),
  subtotal: num(price),
  product: { name: `Camiseta ${productId}`, images: [] },
});

const record = (method: "paypal" | "whatsapp", prices: [number, number]) => ({
  id: 10,
  status: "confirmed",
  paymentMethod: method,
  paypalOrderId: method === "paypal" ? "PP-1" : null,
  total: num(method === "paypal" ? 58.64 : 2170),
  currency: method === "paypal" ? "USD" : "NIO",
  totalNio: num(2170),
  exchangeRate: method === "paypal" ? num(37) : null,
  shippingNio: num(70),
  dedicationNio: num(0),
  dedicationMessage: null,
  user,
  courier: null,
  invoice: null,
  events: [],
  items: [line(1, 5, prices[0]), line(2, 6, prices[1])],
});

const repository = (order: unknown) =>
  new PrismaOrderRepository({
    order: { findUnique: async () => order },
    payment: {
      findUnique: async () => ({
        snapshot: {
          lines: [
            { productId: 5, sizeId: 1, unitPriceNio: 1200, subtotalNio: 1200 },
            { productId: 6, sizeId: 1, unitPriceNio: 900, subtotalNio: 900 },
          ],
        },
      }),
    },
  } as never);

describe("order line currency", () => {
  it("shows córdobas for a PayPal order and keeps the US$ total", async () => {
    const order = (await repository(record("paypal", [32.43, 24.32])).findById(10))!;
    expect(order.items.map((i) => i.subtotal)).toEqual([1200, 900]);
    expect(order).toMatchObject({ total: 58.64, totalNio: 2170, exchangeRate: 37 });
  });

  it("leaves a WhatsApp order as stored", async () => {
    const order = (await repository(record("whatsapp", [1200, 900])).findById(10))!;
    expect(order.items.map((i) => i.subtotal)).toEqual([1200, 900]);
  });
});
