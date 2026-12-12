import { PrismaClient } from "@prisma/client";
import { OrderDetail, OrderSummary } from "../domain/order";
import { OrderRepository } from "../domain/order.repository";

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly db: PrismaClient) {}

  async listSummaries(): Promise<OrderSummary[]> {
    const orders = await this.db.order.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        invoice: { select: { id: true } },
        user: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } },
        items: { select: { quantity: true, product: { select: { name: true } } } },
      },
    });

    return orders.map((order) => {
      const profile = order.user.profile;
      const fullName = profile ? `${profile.firstName} ${profile.lastName}`.trim() : "";
      return {
        id: order.id,
        paypalOrderId: order.paypalOrderId,
        invoiceId: order.invoice?.id ?? null,
        customerName: fullName || order.user.email,
        products: order.items.map((item) => item.product.name),
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        status: order.status,
        total: order.total,
        currency: order.currency,
        createdAt: order.createdAt,
      };
    });
  }

  async listByUser(userId: number): Promise<OrderDetail[]> {
    const orders = await this.db.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        invoice: { select: { id: true } },
        items: { include: { product: { select: { name: true } }, size: { select: { name: true } } } },
      },
    });

    return orders.map((order) => ({
      id: order.id,
      paypalOrderId: order.paypalOrderId,
      invoiceId: order.invoice?.id ?? null,
      status: order.status,
      total: order.total,
      currency: order.currency,
      payerEmail: order.payerEmail,
      payerName: order.payerName,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        size: item.size?.name ?? null,
        quantity: item.quantity,
        unitPriceUsd: item.unitPriceUsd,
        subtotalUsd: item.subtotalUsd,
      })),
    }));
  }
}
