import { PrismaClient } from "@prisma/client";
import { CheckoutRepository } from "../domain/checkout.repository";
import { CheckoutCart, PaidOrder, PlacedOrder } from "../domain/payment";

export class PrismaCheckoutRepository implements CheckoutRepository {
  constructor(private readonly db: PrismaClient) {}

  async findCart(userId: number): Promise<CheckoutCart | null> {
    const cart = await this.db.cart.findUnique({
      where: { userId },
      include: { items: { orderBy: { id: "asc" }, include: { product: true } } },
    });
    if (!cart) return null;
    return {
      cartId: cart.id,
      lines: cart.items.map((item) => ({
        productId: item.productId,
        sizeId: item.sizeId,
        name: item.product.name,
        description: item.product.description,
        quantity: item.quantity,
        unitPrice: item.product.price.toNumber(),
      })),
    };
  }

  async findPlacedOrder(paypalOrderId: string): Promise<(PlacedOrder & { userId: number }) | null> {
    const order = await this.db.order.findUnique({ where: { paypalOrderId }, include: { invoice: true } });
    if (!order?.invoice) return null;
    return { orderId: order.id, invoiceId: order.invoice.id, folio: order.invoice.folio, userId: order.userId };
  }

  recordPaidOrder(paid: PaidOrder): Promise<PlacedOrder> {
    const { payment } = paid;

    return this.db.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          paypalOrderId: payment.paypalOrderId,
          userId: paid.userId,
          status: payment.status,
          payerEmail: payment.payerEmail,
          payerName: payment.payerName,
          total: payment.amountUsd,
          currency: payment.currency,
          items: {
            create: paid.lines.map((line) => ({
              productId: line.productId,
              sizeId: line.sizeId,
              quantity: line.quantity,
              unitPriceUsd: line.unitPriceUsd,
              subtotalUsd: line.subtotalUsd,
            })),
          },
        },
        include: { items: { orderBy: { id: "asc" } } },
      });

      const folio = `FACT-${new Date().getFullYear()}-${String(order.id).padStart(6, "0")}`;
      const invoice = await tx.invoice.create({
        data: {
          orderId: order.id,
          folio,
          customerName: paid.customerName,
          address: payment.shippingAddress,
          phone: payment.payerPhone,
          paymentMethod: payment.paymentMethod,
          total: payment.amountUsd,
          items: { create: order.items.map((item) => ({ orderItemId: item.id })) },
        },
      });

      for (const line of paid.lines) {
        if (line.sizeId === null) continue;
        const size = await tx.size.findUnique({ where: { id: line.sizeId } });
        // The payment is already captured, so never fail here: just do not go below zero.
        await tx.size.update({
          where: { id: line.sizeId },
          data: { stock: Math.max(0, (size?.stock ?? 0) - line.quantity) },
        });
      }

      const productIds = [...new Set(paid.lines.map((line) => line.productId))];
      for (const productId of productIds) {
        const remaining = await tx.size.aggregate({ where: { productId }, _sum: { stock: true }, _count: true });
        if (remaining._count > 0 && (remaining._sum.stock ?? 0) === 0) {
          await tx.product.update({ where: { id: productId }, data: { status: "Agotado" } });
        }
      }

      await tx.cartItem.deleteMany({ where: { cartId: paid.cartId } });
      await tx.cart.update({ where: { id: paid.cartId }, data: { total: 0 } });

      return { orderId: order.id, invoiceId: invoice.id, folio: invoice.folio };
    });
  }
}
