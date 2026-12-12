import { beforeEach, describe, expect, it } from "vitest";
import { CheckoutService } from "../src/modules/payments/application/checkout.service";
import { CheckoutRepository } from "../src/modules/payments/domain/checkout.repository";
import { CapturedPayment, CheckoutCart, GatewayItem, PaidOrder, PlacedOrder } from "../src/modules/payments/domain/payment";
import { PaymentGateway } from "../src/modules/payments/domain/payment-gateway";
import { Product } from "../src/modules/products/domain/product";
import { ProductRepository } from "../src/modules/products/domain/product.repository";
import { UserRepository } from "../src/modules/users/domain/user.repository";
import { BusinessRuleError, ForbiddenError } from "../src/shared/domain/errors";

const payment: CapturedPayment = {
  paypalOrderId: "PAY-1",
  status: "COMPLETED",
  amountUsd: 5.48,
  currency: "USD",
  payerEmail: "buyer@example.com",
  payerName: "Buyer",
  payerPhone: null,
  shippingAddress: null,
  paymentMethod: "PayPal",
};

const product: Product = {
  id: 1,
  name: "Ring",
  description: "Silver",
  price: 100,
  manufacturingCost: 0,
  status: "available",
  publishedAt: null,
  images: [],
  sizes: [{ id: 10, name: "M", stock: 5 }],
};

describe("CheckoutService", () => {
  let cart: CheckoutCart | null;
  let placed: Map<string, PlacedOrder & { userId: number }>;
  let recorded: PaidOrder[];
  let created: GatewayItem[][];
  let captures: number;
  let service: CheckoutService;

  beforeEach(() => {
    cart = { cartId: 1, lines: [{ productId: 1, sizeId: 10, name: "Ring", description: "Silver", quantity: 2, unitPrice: 100 }] };
    placed = new Map();
    recorded = [];
    created = [];
    captures = 0;

    const repository: CheckoutRepository = {
      findCart: async () => cart,
      findPlacedOrder: async (id) => placed.get(id) ?? null,
      recordPaidOrder: async (order) => {
        recorded.push(order);
        const result = { orderId: 1, invoiceId: 1, folio: "FACT-2026-000001" };
        placed.set(order.payment.paypalOrderId, { ...result, userId: order.userId });
        return result;
      },
    };
    const gateway: PaymentGateway = {
      createOrder: async (items) => {
        created.push(items);
        return { id: "PAY-1", status: "CREATED" };
      },
      captureOrder: async () => {
        captures += 1;
        return payment;
      },
    };
    const products = { findById: async () => product } as unknown as ProductRepository;
    const users = {
      findProfile: async () => ({ firstName: "Ana", lastName: "Lopez", email: "ana@example.com" }),
    } as unknown as UserRepository;

    // 36.5 córdobas per dollar: a 100 NIO ring costs 2.74 USD.
    service = new CheckoutService(repository, gateway, products, users, 36.5);
  });

  it("converts cart prices from córdobas to dollars when creating the PayPal order", async () => {
    await service.createPayment(1);
    expect(created[0]).toEqual([
      { name: "Ring", description: "Silver", sku: "PROD-1", quantity: 2, unitAmountUsd: 2.74 },
    ]);
  });

  it("refuses an empty cart and unavailable stock", async () => {
    cart = { cartId: 1, lines: [] };
    await expect(service.createPayment(1)).rejects.toBeInstanceOf(BusinessRuleError);

    cart = { cartId: 1, lines: [{ productId: 1, sizeId: 10, name: "Ring", description: "", quantity: 6, unitPrice: 100 }] };
    await expect(service.createPayment(1)).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it("records the order with dollar prices and the customer's name", async () => {
    const result = await service.capturePayment(1, "PAY-1");
    expect(result.folio).toBe("FACT-2026-000001");
    expect(recorded[0]).toMatchObject({
      userId: 1,
      cartId: 1,
      customerName: "Ana Lopez",
      lines: [{ productId: 1, sizeId: 10, quantity: 2, unitPriceUsd: 2.74, subtotalUsd: 5.48 }],
    });
  });

  it("is idempotent: a repeated capture does not charge or record twice", async () => {
    const first = await service.capturePayment(1, "PAY-1");
    const second = await service.capturePayment(1, "PAY-1");
    expect(second).toEqual(first);
    expect(captures).toBe(1);
    expect(recorded).toHaveLength(1);
  });

  it("does not hand someone else's order to another user", async () => {
    await service.capturePayment(1, "PAY-1");
    await expect(service.capturePayment(2, "PAY-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("does not capture the payment when the cart is empty", async () => {
    cart = { cartId: 1, lines: [] };
    await expect(service.capturePayment(1, "PAY-1")).rejects.toBeInstanceOf(BusinessRuleError);
    expect(captures).toBe(0);
  });
});
